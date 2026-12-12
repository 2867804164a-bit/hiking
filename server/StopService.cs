using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

// Local companion for the existing running server as well as newly installed copies.
static class StopService {
    [DllImport("kernel32.dll",SetLastError=true)]
    static extern bool TerminateProcess(IntPtr handle,uint exitCode);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
    static extern IntPtr CommandLineToArgvW(string commandLine,out int count);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr memory);

    static readonly string ProgramDir=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Server=Path.Combine(ProgramDir,"Trailpack.exe");
    static readonly string Home=Path.GetFullPath(Path.Combine(ProgramDir,".."));
    static bool Same(string a,string b){return String.Equals(a,b,StringComparison.OrdinalIgnoreCase);}

    static bool IsServerCommand(string command){
        if(String.IsNullOrEmpty(command))throw new InvalidOperationException("无法读取运行身份，请使用启动山序的 Windows 账号关闭。");
        int n;
        var argv=CommandLineToArgvW(command,out n);
        if(argv==IntPtr.Zero)throw new Win32Exception();
        try{return n==1;}finally{LocalFree(argv);}
    }
    static List<Process> FindServers(){
        var matches=new List<Process>();
        using(var query=new ManagementObjectSearcher("SELECT ProcessId,ExecutablePath,CommandLine FROM Win32_Process WHERE Name='Trailpack.exe'"))
        using(var rows=query.Get()){
            foreach(ManagementObject row in rows)using(row){
                if(!Same(row["ExecutablePath"] as string,Server)||!IsServerCommand(row["CommandLine"] as string))continue;
                Process p=null;
                try{
                    p=Process.GetProcessById(Convert.ToInt32(row["ProcessId"]));
                    var handle=p.Handle; // Pin this process identity across exit and PID reuse.
                    if(!p.HasExited&&Same(p.MainModule.FileName,Server)){matches.Add(p);p=null;}
                }catch(ArgumentException){}catch(InvalidOperationException){}
                finally{if(p!=null)p.Dispose();}
            }
        }
        return matches;
    }
    static List<Process> Connectors(Process server){
        var children=new List<Process>();
        string sql="SELECT ProcessId FROM Win32_Process WHERE (Name='cloudflared.exe' OR Name='ngrok.exe') AND ParentProcessId="+server.Id;
        using(var query=new ManagementObjectSearcher(sql))
        using(var rows=query.Get()){
            foreach(ManagementObject row in rows)using(row){
                Process p=null;
                try{
                    p=Process.GetProcessById(Convert.ToInt32(row["ProcessId"]));
                    var handle=p.Handle;
                    if(!p.HasExited&&(Same(p.ProcessName,"cloudflared")||Same(p.ProcessName,"ngrok"))&&p.StartTime>=server.StartTime){children.Add(p);p=null;}
                }catch(ArgumentException){}catch(InvalidOperationException){}
                finally{if(p!=null)p.Dispose();}
            }
        }
        return children;
    }
    static void End(Process p){
        // The launcher treats exit code zero as an intentional stop.
        if(!p.HasExited&&!TerminateProcess(p.Handle,0)&&!p.HasExited)throw new Win32Exception();
        if(!p.WaitForExit(8000))throw new IOException("等待服务退出超时，请重试。");
    }
    static void CleanupConnector(string binary){
        string dir=Path.GetDirectoryName(binary);
        string temp=Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar);
        if(!Same(Path.GetDirectoryName(dir),temp)||!Regex.IsMatch(Path.GetFileName(dir),@"^trailpack-tunnel-[0-9a-f]{32}$"))return;
        try{File.Delete(binary);Directory.Delete(dir,false);}catch(IOException){}catch(UnauthorizedAccessException){}
    }
    static void Stop(Process server,string dbPath){
        Database guard=null;
        try{
            // Wait for existing SQLite writes to commit, then prevent new writers until exit.
            if(File.Exists(dbPath)){guard=new Database(dbPath);guard.Call("exec","BEGIN IMMEDIATE","[]");}
            if(server.HasExited)return;
            var children=Connectors(server);
            try{
                var paths=new List<string>();
                foreach(var child in children){
                    try{if(!child.HasExited)paths.Add(child.MainModule.FileName);}catch(InvalidOperationException){}
                }
                End(server);
                foreach(var child in children)End(child);
                foreach(var file in paths)CleanupConnector(file);
            }finally{foreach(var child in children)child.Dispose();}
        }finally{if(guard!=null)guard.Dispose();}
    }
    public static int Main(){
        Console.OutputEncoding=new UTF8Encoding(false);
        try{
            string data=Path.Combine(Home,"用户数据");
            bool stopped=false;
            // A launcher recovering from a previous crash can be between its five-second retries.
            var timer=Stopwatch.StartNew();
            do{
                var servers=FindServers();
                try{foreach(var p in servers){Stop(p,Path.Combine(data,"trailpack.sqlite"));stopped=true;}}
                finally{foreach(var p in servers)p.Dispose();}
                if(stopped||timer.ElapsedMilliseconds>=6500)break;
                Thread.Sleep(400);
            }while(true);
            string lockPath=Path.Combine(data,"服务运行锁");
            using(var lease=File.Exists(lockPath)?new FileStream(lockPath,FileMode.Open,FileAccess.ReadWrite,FileShare.None):null)
                File.Delete(Path.Combine(Home,"当前公网地址.txt"));
            Console.WriteLine(stopped?"山序服务已关闭。":"山序服务已处于关闭状态。");return 0;
        }catch(Exception e){Console.Error.WriteLine("关闭未完成："+e.Message);return 1;}
    }
}
