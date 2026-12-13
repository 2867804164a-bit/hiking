using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Collections.Generic;
using System.Globalization;
using System.Threading;
using System.Web.Script.Serialization;

sealed class Web {
    readonly TcpListener listener;
    readonly Action<Request> handler;
    readonly Semaphore slots=new Semaphore(64,64);
    public Web(bool lan,int port,Action<Request> serve){listener=new TcpListener(lan?IPAddress.Any:IPAddress.Loopback,port);handler=serve;listener.Start(96);}
    public int Port{get{return ((IPEndPoint)listener.LocalEndpoint).Port;}}
    public void Run(){while(true){var c=listener.AcceptTcpClient();if(!slots.WaitOne(0)){c.Close();continue;}
        ThreadPool.QueueUserWorkItem(delegate{try{using(c){c.ReceiveTimeout=15000;c.SendTimeout=30000;using(var stream=c.GetStream())using(var input=new BufferedStream(stream,8192)){
            var r=new Request(stream,input,((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString());
            try{r.Parse();handler(r);}catch(InvalidDataException){r.Error(400,"请求格式无效");}catch(IOException){}catch(Exception ex){Console.Error.WriteLine(ex.Message);r.Error(500,"服务暂时无法处理请求");}
        }}}catch(IOException){}catch(SocketException){}finally{slots.Release();}});
    }}
}
sealed class Request {
    public readonly string Ip;
    public string Method,Target,PathPart,Host;
    public Uri Url;
    public Dictionary<string,string> Headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    public readonly Dictionary<string,string> Out=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    readonly Stream output,input;
    readonly DateTime deadline=DateTime.UtcNow.AddSeconds(35);
    bool sent;
    const int Max=7000000;
    public Request(Stream stream,Stream read,string ip){output=stream;input=read;Ip=ip;}
    static void Require(bool yes){if(!yes)throw new InvalidDataException();}
    string Line(int max){
        var bytes=new List<byte>();
        while(bytes.Count<=max){if(DateTime.UtcNow>deadline)throw new InvalidDataException();int b=input.ReadByte();if(b<0)throw new EndOfStreamException();
            if(b==13){Require(input.ReadByte()==10);return Encoding.ASCII.GetString(bytes.ToArray());}
            Require(b>=32||b==9);bytes.Add((byte)b);}throw new InvalidDataException();
    }
    public void Parse(){
        var parts=Line(8192).Split(' ');Require(parts.Length==3&&(parts[2]=="HTTP/1.1"||parts[2]=="HTTP/1.0"));
        Method=parts[0];Target=parts[1];Require(Target.StartsWith("/")&&!Target.StartsWith("//")&&!Target.Contains("\\")&&!Target.Contains("#"));
        Url=new Uri("http://localhost"+Target);PathPart=Uri.UnescapeDataString(Url.AbsolutePath);
        int n=0;
        for(int i=0;i<100;i++){var line=Line(8192);n+=line.Length;Require(n<=32768);if(line==""){Require(Headers.TryGetValue("host",out Host));return;}
            int p=line.IndexOf(':');Require(p>0);var name=line.Substring(0,p).ToLowerInvariant();foreach(char ch in name)Require((ch>='a'&&ch<='z')||(ch>='0'&&ch<='9')||ch=='-');
            var v=line.Substring(p+1).Trim();if(Headers.ContainsKey(name)){Require(name!="host"&&name!="content-length"&&name!="transfer-encoding");Headers[name]+=(name=="cookie"?"; ":", ")+v;}else Headers.Add(name,v);}
        throw new InvalidDataException();
    }
    void CopyN(MemoryStream dst,int length){var buf=new byte[16384];while(length>0){Require(DateTime.UtcNow<deadline);int n=input.Read(buf,0,Math.Min(length,buf.Length));if(n<=0)throw new EndOfStreamException();dst.Write(buf,0,n);length-=n;}}
    public string Body(){using(var buf=new MemoryStream()){string s;int size;
        if(Headers.TryGetValue("transfer-encoding",out s)){Require(s.Equals("chunked",StringComparison.OrdinalIgnoreCase)&&!Headers.ContainsKey("content-length"));
            while(true){var line=Line(80).Split(';')[0];Require(int.TryParse(line,NumberStyles.HexNumber,CultureInfo.InvariantCulture,out size)&&size>=0);Require(buf.Length+size<=Max);
                if(size==0){Require(Line(128).Length==0);break;}CopyN(buf,size);Require(Line(0).Length==0);}}
        else if(Headers.TryGetValue("content-length",out s)){Require(int.TryParse(s,NumberStyles.None,CultureInfo.InvariantCulture,out size)&&size>=0&&size<=Max);CopyN(buf,size);}
        return Encoding.UTF8.GetString(buf.ToArray());}}
    public void Error(int code,string msg){Send(code,"application/json; charset=utf-8",Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(new{error=msg})));}
    public void Send(int code,string mime,byte[] body){
        if(sent)return;sent=true;var head=new StringBuilder("HTTP/1.1 ").Append(code).Append(code==200?" OK\r\n":" Error\r\n");
        Out["Content-Type"]=mime;Out["Connection"]="close";Out["Content-Length"]=body.Length.ToString(CultureInfo.InvariantCulture);Out["X-Content-Type-Options"]="nosniff";Out["Referrer-Policy"]="same-origin";
        Out["Content-Security-Policy"]="default-src 'self'; connect-src 'self' https://api.github.com/repos/2867804164a-bit/hiking/releases/latest; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'";
        foreach(var p in Out){if(p.Value.IndexOfAny(new[]{'\r','\n'})>=0)throw new InvalidDataException();head.Append(p.Key).Append(": ").Append(p.Value).Append("\r\n");}
        byte[] headers=Encoding.ASCII.GetBytes(head.Append("\r\n").ToString());output.Write(headers,0,headers.Length);if(Method!="HEAD")output.Write(body,0,body.Length);
    }
}
