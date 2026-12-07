using System;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Text;

static class Assets {
    static readonly ZipArchive Archive=ZipFile.OpenRead(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"assets.zip"));
    static readonly Dictionary<string,ZipArchiveEntry> Entries=new Dictionary<string,ZipArchiveEntry>(StringComparer.Ordinal);
    static Assets(){foreach(var e in Archive.Entries)Entries.Add(e.FullName,e);}
    public static byte[] Read(string name){
        ZipArchiveEntry entry;if(!Entries.TryGetValue(name,out entry))return null;
        lock(Archive){using(var s=entry.Open())using(var m=new MemoryStream((int)entry.Length)){s.CopyTo(m);return m.ToArray();}}
    }
    public static string Text(string name){return Encoding.UTF8.GetString(Read(name));}
}
