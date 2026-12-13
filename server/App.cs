using System;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Diagnostics;
using System.Web;
using System.Web.Script.Serialization;
using Jint;

static class App {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly object Gate=new object();
    static readonly HashSet<string> Hosts=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    static readonly Dictionary<string,string> Types=new Dictionary<string,string>{
        {".html","text/html; charset=utf-8"},{".js","text/javascript; charset=utf-8"},{".css","text/css; charset=utf-8"},{".json","application/json"},
        {".webmanifest","application/manifest+json"},{".webp","image/webp"},{".jpg","image/jpeg"},{".png","image/png"},{".svg","image/svg+xml"},{".txt","text/plain; charset=utf-8"}};
    static volatile string origin="";
    static bool quick,publicMode,ngrok;
    static Database database;
    static Engine js;
    public static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=64000000,RecursionLimit=128};
    static void Initialize(string folder){
        Directory.CreateDirectory(folder);database=new Database(Path.Combine(folder,"trailpack.sqlite"));
        js=new Engine();
        js.SetValue("nativeSql",new Func<string,string,string,string>(database.Call));
        js.SetValue("randomHex",new Func<int,string>(Security.RandomHex));
        js.SetValue("scryptHex",new Func<string,string,string>(Security.Scrypt));
        js.SetValue("sameHex",new Func<string,string,bool>(Security.Equal));
        js.SetValue("byteLength",new Func<string,int>(Encoding.UTF8.GetByteCount));
        js.SetValue("cleanAvatar",new Func<string,string>(Security.CleanAvatar));
        js.SetValue("cleanPhoto",new Func<string,string>(Security.CleanPhoto));
        js.SetValue("validIp",new Func<string,bool>(delegate(string s){IPAddress a;return IPAddress.TryParse(s,out a);}));
        js.SetValue("routeData",Assets.Text("routes.json"));
        js.SetValue("equipmentData",Assets.Text("catalog.json"));
        Schema.Open(database,folder,delegate{js.Execute(File.ReadAllText(Path.Combine(Root,"business.js")),"business.js");});
    }
    static void Serve(Request r){
        string current=origin;
        if(publicMode?(current.Length==0||!string.Equals(r.Host,new Uri(current).Authority,StringComparison.OrdinalIgnoreCase)):!Hosts.Contains(r.Host)){r.Error(403,"主机名无效");return;}
        if(r.PathPart.StartsWith("/api/")){
            r.Out["Cache-Control"]="no-store";var qs=HttpUtility.ParseQueryString(r.Url.Query);
            if(r.Method=="GET"&&r.PathPart=="/api/health"){r.Send(200,"application/json",Encoding.UTF8.GetBytes("{\"ok\":true}"));return;}
            string body=r.Method=="POST"?r.Body():"",reply;
            string client=r.Ip,forwarded;
            if(ngrok && r.Headers.TryGetValue("x-forwarded-for",out forwarded)){
                // The agent appends the actual client after any addresses supplied by the browser.
                IPAddress parsed;
                if(IPAddress.TryParse(forwarded.Split(',').Last().Trim(),out parsed))client=parsed.ToString();
            }
            lock(Gate){reply=js.Invoke("handle",new object[]{r.Method,r.PathPart,qs["id"],qs["scope"],Json.Serialize(r.Headers),body,client,current,quick}).ToString();}
            var result=Json.Deserialize<Dictionary<string,object>>(reply);
            var headers=(Dictionary<string,object>)result["headers"];string mime="application/json";
            foreach(var h in headers){if(h.Key.Equals("Content-Type",StringComparison.OrdinalIgnoreCase))mime=(string)h.Value;else r.Out[h.Key]=(string)h.Value;}
            var blob=result["body"] as Dictionary<string,object>;
            var bytes=blob!=null?Convert.FromBase64String((string)blob["$binary"]):Encoding.UTF8.GetBytes((string)result["body"]);
            r.Send(Convert.ToInt32(result["code"]),mime,bytes);return;
        }
        if(r.Method!="GET"&&r.Method!="HEAD"){r.Error(405,"不支持此操作");return;}
        var f=r.PathPart=="/"?"index.html":r.PathPart.Substring(1);string type;
        if(!Regex.IsMatch(f,@"\A[A-Za-z0-9_-][A-Za-z0-9_.-]*\z")||!Types.TryGetValue(Path.GetExtension(f),out type)){r.Error(404,"文件不存在");return;}
        var asset=Assets.Read(f);if(asset==null && f.EndsWith(".jpg") && (f.StartsWith("photo-")||f.StartsWith("diagram-"))){asset=Assets.Read(Path.ChangeExtension(f,".webp"));type="image/webp";}if(asset==null){r.Error(404,"文件不存在");return;}
        if(f=="version.json" || f.EndsWith(".html") || f.EndsWith(".js") || f.EndsWith(".css") || f.EndsWith(".webmanifest"))
            r.Out["Cache-Control"]="no-cache";
        r.Send(200,type,asset);
    }
    static readonly string Home=Path.GetFullPath(Path.Combine(Root,".."));
    static string Setting(string file){
        string path=Path.Combine(Home,"联网设置",file);
        return File.Exists(path)?File.ReadAllText(path).Trim():"";
    }
    static void Address(string value){
        origin=value;
        string file=Path.Combine(Home,"当前公网地址.txt");
        if(value==""){if(File.Exists(file))File.Delete(file);return;}
        string tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
        File.WriteAllText(tmp,value+Environment.NewLine);
        if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
        Console.WriteLine("所有用户打开同一地址  "+value);
    }
    static void RestoreLegacy(string data,string legacy){
        string dest=Path.Combine(data,"trailpack.sqlite");
        if(File.Exists(dest))return;
        var candidates=new[]{"data-internet","data"}.Select(d=>Path.Combine(legacy,d,"trailpack.sqlite")).Where(File.Exists).ToArray();
        if(candidates.Length==0)return;
        string selected=candidates[0];
        if(candidates.Length==2){
            using(var first=new Database(selected)){if(first.Call("one","SELECT 1 AS found FROM users LIMIT 1","[]")=="null")selected=candidates[1];}
        }
        string tmp=dest+"."+Guid.NewGuid().ToString("N")+".tmp";
        using(var old=new Database(selected)){old.Call("run","VACUUM INTO ?",Json.Serialize(new[]{tmp}));}
        using(var snap=new Database(tmp)){if(!snap.Call("one","PRAGMA integrity_check","[]").Contains("\"ok\""))throw new Exception("旧库校验失败");}
        File.Move(tmp,dest);
        Console.WriteLine("已导入原数据库 "+selected);
    }
    public static int Main(string[] args){
        try{
            Console.OutputEncoding=new UTF8Encoding(false);
            string data=Environment.GetEnvironmentVariable("TRAILPACK_DATA");
            if(string.IsNullOrWhiteSpace(data))data=Path.Combine(Home,"用户数据");
            if(args.Length>0&&args[0]=="data")
                return Maintenance.Run(data,args.Length>1?args[1]:null);
            string url=(Environment.GetEnvironmentVariable("TRAILPACK_PUBLIC_ORIGIN")??Setting("固定域名.txt")).Trim();
            string token=Path.Combine(Home,"联网设置","隧道令牌.txt");
            bool named=Setting("隧道令牌.txt")!="";
            string ngrokToken=(Environment.GetEnvironmentVariable("NGROK_AUTHTOKEN")??Setting("ngrok令牌.txt")).Trim();
            ngrok=ngrokToken.Length>0;
            if(ngrok && named)throw new Exception("请只配置一种公网隧道，清空未使用的令牌文件。");
            if(ngrok && !Regex.IsMatch(ngrokToken,@"\A[A-Za-z0-9_.-]+\z"))throw new Exception("ngrok令牌.txt 只需粘贴 Authtoken 本身。");
            if(url!=""){
                Uri u;if(!Uri.TryCreate(url,UriKind.Absolute,out u)||u.Scheme!="https"||u.UserInfo!=""||u.AbsoluteUri!=u.GetLeftPart(UriPartial.Authority)+"/")throw new Exception("固定域名请填完整的 https:// 域名，不含路径。");
                url=u.GetLeftPart(UriPartial.Authority);
            }else if(named)throw new Exception("请同时填写固定域名与隧道令牌。");
            publicMode=true;quick=!ngrok && (url==""||named);
            Directory.CreateDirectory(data);
            using(var held=new FileStream(Path.Combine(data,"服务运行锁"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
                bool prepare=args.Length==2&&args[0]=="prepare";
                RestoreLegacy(data,prepare?Path.GetFullPath(args[1]):Home);
                Initialize(data);
                if(prepare){Console.WriteLine("用户数据库已就绪。");database.Dispose();return 0;}
                Console.WriteLine("用户数据  "+Path.Combine(data,"trailpack.sqlite"));
                int port=int.Parse(Environment.GetEnvironmentVariable("PORT")??(url==""?"0":"4786"));
                var server=new Web(false,port,Serve);
                Address("");
                if(ngrok){
                    Tunnel.OpenNgrok(server.Port,url,ngrokToken,delegate(string value){
                        if(url==""){
                            string settings=Path.Combine(Home,"联网设置");
                            Directory.CreateDirectory(settings);
                            File.WriteAllText(Path.Combine(settings,"固定域名.txt"),value+Environment.NewLine);
                            url=value;
                        }
                        Address(value);
                    });
                }else if(url!="")Address(url);
                if(quick){Console.WriteLine("正在连接公网…");Tunnel.Open(server.Port,url,named?token:null,Address);}
                else if(!ngrok)Console.WriteLine("使用已配置的 HTTPS 反向代理，源站端口 "+server.Port);
                server.Run();return 0;
            }
        }catch(Exception e){Console.Error.WriteLine(e.Message);return 2;}
    }
}
