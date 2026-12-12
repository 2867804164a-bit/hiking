using System;
using System.IO;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Diagnostics;
using System.Text.RegularExpressions;
using System.Security.Cryptography;
using System.Threading;
using System.Runtime.InteropServices;

static class Tunnel {
    static Process child;
    static string temp;
    static int stopping;
    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int info,IntPtr data,uint len);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    static IntPtr job;
    static void Guard(Process process){
        // Windows x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION, KillOnJobClose.
        job=CreateJobObject(IntPtr.Zero,null);if(job==IntPtr.Zero)return;
        var bytes=new byte[144];BitConverter.GetBytes(0x2000).CopyTo(bytes,16);var p=Marshal.AllocHGlobal(bytes.Length);
        try{Marshal.Copy(bytes,0,p,bytes.Length);if(!SetInformationJobObject(job,9,p,144)||!AssignProcessToJobObject(job,process.Handle)){CloseHandle(job);job=IntPtr.Zero;}}
        finally{Marshal.FreeHGlobal(p);}
    }
    static void Stop(){
        if(Interlocked.Exchange(ref stopping,1)!=0)return;
        try{if(job!=IntPtr.Zero)CloseHandle(job);if(child!=null&&!child.HasExited)child.Kill();if(child!=null)child.WaitForExit(4000);}catch{}
        if(temp!=null){try{File.Delete(Path.Combine(temp,"cloudflared.exe"));Directory.Delete(temp);}catch{}}
    }
    static string Quote(string p){return "\""+p+"\"";}
    static void OnExit(){
        AppDomain.CurrentDomain.ProcessExit+=delegate{Stop();};
        Console.CancelKeyPress+=delegate(object o,ConsoleCancelEventArgs e){e.Cancel=true;Stop();Environment.Exit(0);};
    }
    public static void OpenNgrok(int port,string fixedOrigin,string token,Action<string> announce){
        string binary=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Ridgefold","tools","ngrok.exe");
        if(!File.Exists(binary)){
            binary=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ngrok.exe");
            if(!File.Exists(binary))throw new Exception("请先将官方 ngrok.exe 放在服务程序目录，或安装到 %LOCALAPPDATA%\\\\Ridgefold\\\\tools。");
        }
        OnExit();
        var monitor=new Thread(delegate(){
            var json=new JavaScriptSerializer();
            int wait=2;
            while(stopping==0){
                try{
                    string args="http http://127.0.0.1:"+port+" --log stdout --log-format json --inspect=false";
                    if(fixedOrigin!="")args+=" --url "+Quote(fixedOrigin);
                    var info=new ProcessStartInfo(binary,args){UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true,CreateNoWindow=true};
                    // The free ngrok agent connects directly to its gateway.
                    foreach(string variable in new[]{"HTTP_PROXY","HTTPS_PROXY","ALL_PROXY"})info.EnvironmentVariables.Remove(variable);
                    info.EnvironmentVariables["NGROK_AUTHTOKEN"]=token;
                    using(var process=new Process{StartInfo=info}){
                        process.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs e){
                            if(e.Data==null)return;
                            var error=Regex.Match(e.Data,@"ERR_NGROK_\d+");
                            if(error.Success)Console.Error.WriteLine("ngrok 连接错误 "+error.Value);
                        };
                        process.Start();child=process;Guard(process);process.BeginErrorReadLine();
                        string line;
                        while((line=process.StandardOutput.ReadLine())!=null && stopping==0){
                            Dictionary<string,object> record;
                            try{record=json.Deserialize<Dictionary<string,object>>(line);}catch{continue;}
                            object message,endpoint;
                            if(record==null || !record.TryGetValue("msg",out message))continue;
                            if((string)message=="started tunnel" && record.TryGetValue("url",out endpoint)){
                                Uri uri;string candidate=endpoint as string;
                                if(!Uri.TryCreate(candidate,UriKind.Absolute,out uri)||uri.Scheme!="https"||uri.HostNameType!=UriHostNameType.Dns||uri.UserInfo!=""||candidate.TrimEnd('/')!=uri.GetLeftPart(UriPartial.Authority))continue;
                                string address=uri.GetLeftPart(UriPartial.Authority);
                                if(fixedOrigin!="" && !String.Equals(fixedOrigin,address,StringComparison.OrdinalIgnoreCase))throw new Exception("隧道返回的网址与绑定的网址不一致。");
                                announce(address);fixedOrigin=address;wait=2;
                                Console.WriteLine("固定公网连接已建立。");
                            }else{
                                var error=Regex.Match(line,@"ERR_NGROK_\d+");
                                if(error.Success)Console.Error.WriteLine("ngrok 连接错误 "+error.Value);
                            }
                        }
                        process.WaitForExit();
                    }
                }catch(Exception ex){Console.Error.WriteLine(ex.Message);}
                if(job!=IntPtr.Zero){CloseHandle(job);job=IntPtr.Zero;}
                child=null;
                if(stopping!=0)break;
                Console.WriteLine("固定公网连接中断，"+wait+" 秒后重连。");
                Thread.Sleep(wait*1000);wait=Math.Min(30,wait*2);
            }
        });
        monitor.IsBackground=true;monitor.Start();
    }
    public static void Open(int port,string fixedOrigin,string tokenFile,Action<string> announce){
        string binary=Environment.GetEnvironmentVariable("CLOUDFLARED_PATH");
        OnExit();
        if(string.IsNullOrEmpty(binary)){
            string root=AppDomain.CurrentDomain.BaseDirectory;
            temp=Path.Combine(Path.GetTempPath(),"trailpack-tunnel-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(temp);
            binary=Path.Combine(temp,"cloudflared.exe");
            string tar=Path.Combine(Environment.SystemDirectory,"tar.exe");
            using(var unpack=Process.Start(new ProcessStartInfo(tar,"-xJf "+Quote(Path.Combine(root,"connector.tar.xz"))+" -C "+Quote(temp)+" cloudflared.exe"){UseShellExecute=false,CreateNoWindow=true})){
                unpack.WaitForExit();if(unpack.ExitCode!=0)throw new Exception("公网连接器解压失败，请重新解压完整包。");}
            using(var f=File.OpenRead(binary))using(var sha=SHA256.Create()){
                if(Security.Hex(sha.ComputeHash(f))!="555b46c85582461d189cac30d14ad05480d612613801be9f110b8ce08c5b2113")throw new Exception("公网连接器校验失败。");}
        }
        var monitor=new Thread(delegate(){
            int failures=0;
            while(stopping==0){
                bool connected=false;
                string address=fixedOrigin==""?null:fixedOrigin;
                try{
                    string protocol=failures%2==0?"":" --protocol http2";
                    string args="tunnel --no-autoupdate"+protocol+(tokenFile==null?" --url http://127.0.0.1:"+port:" run --token-file "+Quote(tokenFile));
                    using(var process=new Process{StartInfo=new ProcessStartInfo(binary,args){UseShellExecute=false,RedirectStandardError=true,RedirectStandardOutput=true,CreateNoWindow=true}}){
                        object gate=new object(); bool announced=false;
                        DataReceivedEventHandler line=delegate(object sender,DataReceivedEventArgs e){if(e.Data==null||stopping!=0)return;lock(gate){
                            var m=Regex.Match(e.Data,@"https://[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com\b",RegexOptions.IgnoreCase);
                            if(address==null&&m.Success)address=m.Value;
                            if(e.Data.Contains("Registered tunnel connection"))connected=true;
                            if(address!=null&&connected&&!announced){announced=true;if(tokenFile==null)announce(address);Console.WriteLine("公网连接已建立。");}
                            if(e.Data.Contains("ERR"))Console.Error.WriteLine(e.Data);
                        }};
                        process.ErrorDataReceived+=line;process.OutputDataReceived+=line;
                        process.Start();child=process;Guard(process);process.BeginOutputReadLine();process.BeginErrorReadLine();
                        if(!process.WaitForExit(90000)){lock(gate){if(!connected&&!process.HasExited)process.Kill();}}
                        process.WaitForExit();
                        child=null;
                    }
                }catch(Exception ex){Console.Error.WriteLine(ex.Message);}
                if(stopping!=0)break;
                if(job!=IntPtr.Zero){CloseHandle(job);job=IntPtr.Zero;}
                if(tokenFile==null)announce("");
                failures=connected?1:Math.Min(15,failures+1);
                int wait=Math.Min(30,2*failures);
                Console.WriteLine("公网连接中断，"+wait+" 秒后自动重试。");
                Thread.Sleep(wait*1000);
            }
        });
        monitor.IsBackground=true;monitor.Start();
    }
}
