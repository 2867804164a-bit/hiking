using System;
using System.Text;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Security.Cryptography;
static class Security {
    public static string Hex(byte[] bytes){return BitConverter.ToString(bytes).Replace("-","").ToLowerInvariant();}
    public static string RandomHex(int n){var b=new byte[n];using(var rng=RandomNumberGenerator.Create())rng.GetBytes(b);return Hex(b);}
    public static bool Equal(string a,string b){if(a.Length!=b.Length)return false;int diff=0;for(int i=0;i<a.Length;i++)diff|=a[i]^b[i];return diff==0;}
    static uint Rotate(uint x,int b){return (x<<b)|(x>>(32-b));}
    static void Quarter(uint[] v,int a,int b,int c,int d){unchecked{v[b]^=Rotate(v[a]+v[d],7);v[c]^=Rotate(v[b]+v[a],9);v[d]^=Rotate(v[c]+v[b],13);v[a]^=Rotate(v[d]+v[c],18);}}
    static void Mix(uint[] data,uint[] output,uint[] x,uint[] state){
        Array.Copy(data,240,x,0,16);
        for(int i=0;i<16;i++){
            for(int j=0;j<16;j++){x[j]^=data[16*i+j];state[j]=x[j];}
            for(int r=0;r<4;r++){
                Quarter(state,0,4,8,12);Quarter(state,5,9,13,1);Quarter(state,10,14,2,6);Quarter(state,15,3,7,11);
                Quarter(state,0,1,2,3);Quarter(state,5,6,7,4);Quarter(state,10,11,8,9);Quarter(state,15,12,13,14);
            }
            int start=(i/2+(i%2)*8)*16;
            for(int j=0;j<16;j++)output[start+j]=x[j]=unchecked(x[j]+state[j]);
        }
        Array.Copy(output,data,256);
    }
    static byte[] Pbkdf(byte[] password,byte[] salt,int size){
        using(var hmac=new HMACSHA256(password)){var input=new byte[salt.Length+4];Array.Copy(salt,input,salt.Length);var dst=new byte[size];
            for(int i=0;i<size;i+=32){int block=i/32+1;for(int j=0;j<4;j++)input[salt.Length+3-j]=(byte)(block>>(8*j));Array.Copy(hmac.ComputeHash(input),0,dst,i,Math.Min(32,size-i));}
            return dst;}
    }
    // RFC 7914 parameters used by Node's scryptSync defaults, including existing accounts.
    public static string Scrypt(string password,string salt){
        byte[] key=Encoding.UTF8.GetBytes(password),bytes=Pbkdf(key,Encoding.UTF8.GetBytes(salt),1024);
        var x=new uint[256];var v=new uint[16384*256];var outbuf=new uint[256];var tmp=new uint[16];var state=new uint[16];
        Buffer.BlockCopy(bytes,0,x,0,1024);
        for(int i=0;i<16384;i++){Array.Copy(x,0,v,i*256,256);Mix(x,outbuf,tmp,state);}
        for(int i=0;i<16384;i++){int idx=(int)(x[240]&16383)*256;for(int j=0;j<256;j++)x[j]^=v[idx+j];Mix(x,outbuf,tmp,state);}
        Buffer.BlockCopy(x,0,bytes,0,1024);return Hex(Pbkdf(key,bytes,64));
    }
    public static string CleanPhoto(string base64){return CleanImage(base64,0);}
    public static string CleanAvatar(string base64){return CleanImage(base64,256);}
    static string CleanImage(string base64,int maxSide){
        try{
            var b=Convert.FromBase64String(base64);
            if(b.Length<4||b[0]!=255||b[1]!=216)return "";
            // Inspect SOF before allocating a decoded bitmap.
            bool ok=false;int p=2;
            while(p+4<b.Length && b[p]==255){int m=b[++p];p++;if(m==255){p--;continue;}if(m==218||m==217)break;if(m==1||(m>=208&&m<=215))continue;int len=b[p]*256+b[p+1];if(len<2||p+len>b.Length)return "";
                if(m>=192&&m<=207&&m!=196&&m!=200&&m!=204){if(len<8)return "";int h=b[p+3]*256+b[p+4],w=b[p+5]*256+b[p+6];ok=h>0&&w>0&&(long)h*w<=2000000&&(maxSide==0||(h==w&&w<=maxSide));break;}p+=len;}
            if(!ok)return "";
            using(var input=new MemoryStream(b))using(var img=Image.FromStream(input,false,true))using(var bmp=new Bitmap(img.Width,img.Height,PixelFormat.Format24bppRgb))using(var g=Graphics.FromImage(bmp))using(var output=new MemoryStream()){
                g.DrawImageUnscaled(img,0,0);bmp.Save(output,ImageFormat.Jpeg);return Convert.ToBase64String(output.ToArray());}
        }catch{return "";}
    }
}
