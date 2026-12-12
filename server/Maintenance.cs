using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;

static class Maintenance {
    public static int Run(string folder,string option){
        string file=Path.Combine(folder,"trailpack.sqlite");
        Console.WriteLine("山序 · 用户数据管理\n数据库  "+file);
        if(!File.Exists(file))throw new Exception("请先运行启动.cmd，建立共享用户库。");
        bool menu=String.IsNullOrEmpty(option);
        do {
            if(menu){
                Console.WriteLine("\n1  检查数据库   2  创建完整备份   3  打开数据目录   0  退出");
                string pick=Console.ReadLine();
                if(pick==null||pick.Trim()=="0")return 0;
                var options=new[]{"check","backup","open"};
                int n;
                if(!int.TryParse(pick,out n)||n<1||n>options.Length){Console.WriteLine("请输入菜单中的数字。");continue;}
                option=options[n-1];
            }
            using(var db=new Database(file)){
                if(option=="check"){
                    db.Call("exec","BEGIN","[]");
                    Schema.Verify(db);
                    Console.WriteLine("完整性与关联检查通过。");
                    foreach(var r in new[]{new[]{"用户","users"},new[]{"行囊方案","saved_plans"},new[]{"路线登记","registrations"},new[]{"山野记录","posts"},new[]{"邀请","invites"},new[]{"游戏存档","expeditions"},new[]{"广场帖子","summit_topics"},new[]{"广场回复","summit_replies"},new[]{"私聊消息","summit_messages"}}){
                        if(db.Call("one","SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",App.Json.Serialize(new[]{r[1]}))=="null")continue;
                        string table=r[1];
                        if(table=="summit_topics" && db.Call("one","SELECT 1 FROM sqlite_master WHERE name='summit_visible_topics'","[]")!="null")table="summit_visible_topics";
                        var count=App.Json.Deserialize<Dictionary<string,long>>(db.Call("one","SELECT COUNT(*) AS n FROM "+table,"[]"));
                        Console.WriteLine(r[0]+"  "+count["n"]);
                    }
                    db.Call("exec","COMMIT","[]");
                }else if(option=="backup"){
                    Console.WriteLine("已校验的备份  "+Schema.Snapshot(db,Path.Combine(folder,"备份"),"山序用户数据"));
                }else if(option=="open"){
                    Process.Start(new ProcessStartInfo(folder){UseShellExecute=true});
                }else throw new Exception("未知管理操作。");
            }
        }while(menu);
        return 0;
    }
}
