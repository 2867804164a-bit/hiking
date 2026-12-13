using System;
using System.IO;
using System.Collections.Generic;

static class Schema {
    const int Version = 4;
    static int ReadVersion(Database db) {
        var row=App.Json.Deserialize<Dictionary<string,int>>(db.Call("one","PRAGMA user_version","[]"));
        return row["user_version"];
    }
    // SQLite's integrity_check can pass after an entire table has been lost.
    // Check before business.js can silently recreate a missing table as empty.
    static void VerifyLayout(Database db,int version) {
        if(version<0 || version>Version) throw new Exception("数据库版本不兼容，请使用与用户库匹配的 Ridgefold 版本。");
        if(version<4)return;
        var required=new[]{
            "users","sessions","posts","invites","saved_plans","book_state","registrations",
            "expeditions","summit_profiles","summit_topics","summit_replies","summit_likes",
            "summit_follows","summit_messages","summit_visible_topics"
        };
        foreach(string name in required){
            string kind=name=="summit_visible_topics"?"view":"table";
            if(db.Call("one","SELECT 1 FROM sqlite_master WHERE type=? AND name=?",App.Json.Serialize(new[]{kind,name}))=="null")
                throw new Exception("数据库结构不完整，缺少 "+name+"。请先保留当前数据并核对完整备份。");
        }
    }
    public static void Verify(Database db) {
        VerifyLayout(db,ReadVersion(db));
        if (db.Call("all","PRAGMA integrity_check","[]") != "[{\"integrity_check\":\"ok\"}]" ||
            db.Call("one","PRAGMA foreign_key_check","[]") != "null")
            throw new Exception("用户库的完整性或关联检查失败，请检查备份后重试。");
    }
    public static string Snapshot(Database db,string directory,string prefix) {
        Directory.CreateDirectory(directory);
        string name=prefix+"-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N").Substring(0,8)+".sqlite";
        string file=Path.Combine(directory,name),temp=file+".partial";
        try {
            db.Call("run","VACUUM INTO ?",App.Json.Serialize(new[]{temp}));
            using(var copy=new Database(temp)){Verify(copy);}
            File.Move(temp,file);
            return file;
        } finally { if(File.Exists(temp))File.Delete(temp); }
    }
    public static void Open(Database db,string folder,Action initialize) {
        int version=ReadVersion(db);
        VerifyLayout(db,version);
        if(version<Version && db.Call("one","SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1","[]")!="null"){
            Verify(db);
            string file=Snapshot(db,Path.Combine(folder,"升级备份"),"升级前");
            Console.WriteLine("升级备份  "+file);
        }
        db.Call("exec","PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE","[]");
        try{
            initialize();
            if(version==0){
                db.Call("exec",@"CREATE TABLE expeditions(uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,revision INTEGER NOT NULL CHECK(revision>0),body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS posts_trip ON posts(uid,kind,status,day DESC);
CREATE INDEX IF NOT EXISTS posts_feed ON posts(status,id DESC);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS invites_received ON invites(recipient,id DESC);
CREATE INDEX IF NOT EXISTS invites_sent ON invites(sender,id DESC);
PRAGMA user_version=1","[]");
                Verify(db);
            }
            if(version<2){
                db.Call("exec",@"CREATE TABLE summit_profiles(uid INTEGER PRIMARY KEY REFERENCES users(id),bio TEXT NOT NULL,tint TEXT NOT NULL);
CREATE TABLE summit_topics(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id),circle TEXT NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,photo BLOB,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX summit_topics_author ON summit_topics(uid,id DESC);
CREATE TABLE summit_replies(id INTEGER PRIMARY KEY,pid INTEGER NOT NULL REFERENCES summit_topics(id),uid INTEGER NOT NULL REFERENCES users(id),body TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX summit_replies_topic ON summit_replies(pid,id);
CREATE TABLE summit_likes(pid INTEGER NOT NULL REFERENCES summit_topics(id),uid INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(pid,uid));
CREATE TABLE summit_follows(follower INTEGER NOT NULL REFERENCES users(id),followed INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(follower,followed),CHECK(follower<>followed));
CREATE INDEX summit_followers ON summit_follows(followed);
CREATE TABLE summit_messages(id INTEGER PRIMARY KEY,sender INTEGER NOT NULL REFERENCES users(id),recipient INTEGER NOT NULL REFERENCES users(id),body TEXT NOT NULL,client_key TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,seen INTEGER NOT NULL DEFAULT 0,CHECK(sender<>recipient),UNIQUE(sender,client_key));
CREATE INDEX summit_outgoing ON summit_messages(sender,recipient,id);
CREATE INDEX summit_incoming ON summit_messages(recipient,sender,id);
PRAGMA user_version=2","[]");
                Verify(db);
            }
            if(version<3){
                db.Call("exec",@"ALTER TABLE summit_profiles ADD COLUMN avatar BLOB;
ALTER TABLE summit_profiles ADD COLUMN avatar_key TEXT;
PRAGMA user_version=3","[]");
                Verify(db);
            }
            if(version<4){
                db.Call("exec",@"ALTER TABLE summit_topics ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1));
CREATE VIEW summit_visible_topics AS SELECT * FROM summit_topics WHERE deleted=0;
PRAGMA user_version=4","[]");
                Verify(db);
            }
            db.Call("exec","COMMIT","[]");
        }catch{db.Call("exec","ROLLBACK","[]");throw;}
    }
}
