using System;
using System.Text;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Web.Script.Serialization;

sealed class Database : IDisposable {
    const string Lib="winsqlite3.dll";
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_open(byte[] name,out IntPtr db);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_close(IntPtr db);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_busy_timeout(IntPtr db,int ms);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_exec(IntPtr db,byte[] sql,IntPtr callback,IntPtr data,IntPtr err);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_prepare_v2(IntPtr db,byte[] sql,int len,out IntPtr st,IntPtr tail);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_finalize(IntPtr st);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_step(IntPtr st);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_text(IntPtr st,int n,byte[] val,int len,IntPtr free);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_blob(IntPtr st,int n,byte[] val,int len,IntPtr free);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_double(IntPtr st,int n,double val);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_int64(IntPtr st,int n,long val);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_bind_null(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_text(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_blob(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_name(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_bytes(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_type(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_count(IntPtr st);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern long sqlite3_column_int64(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern double sqlite3_column_double(IntPtr st,int n);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern long sqlite3_last_insert_rowid(IntPtr db);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_changes(IntPtr db);
    readonly IntPtr db;
    static byte[] Z(string s){return Encoding.UTF8.GetBytes(s+"\0");}
    static void Check(int r){if(r!=0)throw new InvalidOperationException("数据库操作失败 ("+r+")");}
    public Database(string p){Check(sqlite3_open(Z(p),out db));Check(sqlite3_busy_timeout(db,5000));}
    public void Dispose(){sqlite3_close(db);}
    void Bind(IntPtr st,int n,object value){
        var copy=new IntPtr(-1);
        if(value==null){Check(sqlite3_bind_null(st,n));return;}
        if(value is string){var b=Z((string)value);Check(sqlite3_bind_text(st,n,b,b.Length-1,copy));return;}
        var blob=value as Dictionary<string,object>;
        if(blob!=null){var b=Convert.FromBase64String((string)blob["$binary"]);Check(sqlite3_bind_blob(st,n,b,b.Length,copy));return;}
        if(value is double || value is decimal){Check(sqlite3_bind_double(st,n,Convert.ToDouble(value)));return;}
        Check(sqlite3_bind_int64(st,n,Convert.ToInt64(value)));
    }
    public string Call(string op,string sql,string args){
        if(op=="exec"){Check(sqlite3_exec(db,Z(sql),IntPtr.Zero,IntPtr.Zero,IntPtr.Zero));return "null";}
        IntPtr st;Check(sqlite3_prepare_v2(db,Z(sql),-1,out st,IntPtr.Zero));
        try{
            var json=new JavaScriptSerializer{MaxJsonLength=64000000};var bindings=json.Deserialize<object[]>(args);
            for(int i=0;i<bindings.Length;i++)Bind(st,i+1,bindings[i]);
            var list=new List<object>();int rc;
            while((rc=sqlite3_step(st))==100){
                var row=new Dictionary<string,object>();
                for(int i=0;i<sqlite3_column_count(st);i++){
                    string name=Marshal.PtrToStringAnsi(sqlite3_column_name(st,i));int type=sqlite3_column_type(st,i);
                    if(type==1)row[name]=sqlite3_column_int64(st,i);
                    else if(type==2)row[name]=sqlite3_column_double(st,i);
                    else if(type==3||type==4){var ptr=type==3?sqlite3_column_text(st,i):sqlite3_column_blob(st,i);var b=new byte[sqlite3_column_bytes(st,i)];if(b.Length>0)Marshal.Copy(ptr,b,0,b.Length);row[name]=type==3?(object)Encoding.UTF8.GetString(b):new Dictionary<string,string>{{"$binary",Convert.ToBase64String(b)}};}
                    else row[name]=null;
                }
                if(op=="one")return json.Serialize(row);
                list.Add(row);
            }
            if(rc!=101)Check(rc);
            return op=="one"?"null":op=="run"?json.Serialize(new{changes=sqlite3_changes(db),lastInsertRowid=sqlite3_last_insert_rowid(db)}):json.Serialize(list);
        }finally{sqlite3_finalize(st);}
    }
}
