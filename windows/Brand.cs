using System;
using System.IO;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
class Brand {
    static byte[] Draw(int size, bool square) {
        using (var image = new Bitmap(size,size))
        using (var g = Graphics.FromImage(image))
        using (var path = new GraphicsPath())
        using (var buffer = new MemoryStream()) {
            g.SmoothingMode=SmoothingMode.AntiAlias;
            g.ScaleTransform(size/512f,size/512f);
            if(square) path.AddRectangle(new Rectangle(0,0,512,512));
            else {
                path.AddArc(0,0,208,208,180,90);
                path.AddArc(304,0,208,208,270,90);
                path.AddArc(304,304,208,208,0,90);
                path.AddArc(0,304,208,208,90,90);
                path.CloseFigure();
            }
            using(var gradient=new LinearGradientBrush(new Point(22,0),new Point(450,500),Color.FromArgb(54,129,255),Color.FromArgb(17,54,162)))g.FillPath(gradient,path);
            if(square){g.TranslateTransform(41,41);g.ScaleTransform(.84f,.84f);}
            g.FillPolygon(Brushes.White,new Point[]{new Point(118,394),new Point(118,118),new Point(186,118),new Point(327,297),new Point(327,213),new Point(394,213),new Point(394,394),new Point(327,394),new Point(185,214),new Point(185,394)});
            using(var accent=new SolidBrush(Color.FromArgb(94,244,211)))g.FillEllipse(accent,322,116,77,77);
            image.Save(buffer,ImageFormat.Png);
            return buffer.ToArray();
        }
    }
    static void Main(){
        foreach(int n in new int[]{180,192,512}) File.WriteAllBytes("public/app-"+n+".png",Draw(n,false));
        File.WriteAllBytes("public/app-maskable.png",Draw(512,true));
        int[] sizes={16,24,32,48,64,128,256};
        using(var file=new BinaryWriter(File.Create("windows/NexCRM.ico"))){
            file.Write((short)0);file.Write((short)1);file.Write((short)sizes.Length);
            int offset=6+16*sizes.Length;
            foreach(int n in sizes){
                byte[] data=Draw(n,false);
                file.Write((byte)n);file.Write((byte)n);file.Write((short)0);file.Write((short)1);file.Write((short)32);
                file.Write(data.Length);file.Write(offset);offset+=data.Length;
            }
            foreach(int n in sizes)file.Write(Draw(n,false));
        }
    }
}
