using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;

static class Maintenance {
    public static int Run(string folder,bool roles,string option,string name){
        string file=Path.Combine(folder,"trailpack.sqlite");
        Console.WriteLine((roles?"山序 · 管理员权限":"山序 · 用户数据管理")+"\n数据库  "+file);
        if(!File.Exists(file))throw new Exception("请先运行启动.cmd，建立共享用户库。");
        bool menu=String.IsNullOrEmpty(option);
        do {
            if(menu){
                Console.WriteLine(roles?"\n1  查看工作人员   2  授予权限   3  撤销权限   0  退出":"\n1  检查数据库   2  创建完整备份   3  打开数据目录   0  退出");
                string pick=Console.ReadLine();
                if(pick==null||pick.Trim()=="0")return 0;
                var options=roles?new[]{"list","grant","revoke"}:new[]{"check","backup","open"};
                int n;
                if(!int.TryParse(pick,out n)||n<1||n>options.Length){Console.WriteLine("请输入菜单中的数字。");continue;}
                option=options[n-1];
            }
            using(var db=new Database(file)){
                if(!roles&&option=="check"){
                    db.Call("exec","BEGIN","[]");
                    Schema.Verify(db);
                    Console.WriteLine("完整性与关联检查通过。");
                    foreach(var r in new[]{new[]{"用户","users"},new[]{"行囊方案","saved_plans"},new[]{"路线登记","registrations"},new[]{"投稿","posts"},new[]{"邀请","invites"},new[]{"游戏存档","expeditions"},new[]{"社区话题","summit_topics"},new[]{"社区回复","summit_replies"},new[]{"私聊消息","summit_messages"}}){
                        if(db.Call("one","SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",App.Json.Serialize(new[]{r[1]}))=="null")continue;
                        var count=App.Json.Deserialize<Dictionary<string,long>>(db.Call("one","SELECT COUNT(*) AS n FROM "+r[1],"[]"));
                        Console.WriteLine(r[0]+"  "+count["n"]);
                    }
                    db.Call("exec","COMMIT","[]");
                }else if(!roles&&option=="backup"){
                    Console.WriteLine("已校验的备份  "+Schema.Snapshot(db,Path.Combine(folder,"备份"),"山序用户数据"));
                }else if(!roles&&option=="open"){
                    Process.Start(new ProcessStartInfo(folder){UseShellExecute=true});
                }else if(roles&&option=="list"){
                    var list=App.Json.Deserialize<Dictionary<string,string>[]>(db.Call("all","SELECT name FROM users WHERE staff=1 ORDER BY name","[]"));
                    Console.WriteLine("工作人员数  "+list.Length);foreach(var user in list)Console.WriteLine(user["name"]);
                }else if(roles&&(option=="grant"||option=="revoke")){
                    if(menu||name==null){Console.Write(option=="grant"?"输入要授予权限的已注册昵称：":"输入要撤销权限的已注册昵称：");name=Console.ReadLine();}
                    if(String.IsNullOrWhiteSpace(name)){Console.WriteLine("未输入昵称。");if(!menu)return 2;continue;}
                    var result=App.Json.Deserialize<Dictionary<string,long>>(db.Call("run","UPDATE users SET staff=? WHERE name=?",App.Json.Serialize(new object[]{option=="grant"?1:0,name.Trim()})));
                    bool found=result["changes"]!=0;
                    Console.WriteLine(found?(option=="grant"?"已授予工作人员复核权限。":"已撤销工作人员复核权限。"):"未找到此账号。");
                    if(!menu&&!found)return 2;
                }else throw new Exception("未知管理操作。");
            }
        }while(menu);
        return 0;
    }
}
