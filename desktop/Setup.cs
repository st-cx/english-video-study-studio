using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: System.Reflection.AssemblyTitle("英语精听工作室 · 完整版安装向导")]
[assembly: System.Reflection.AssemblyVersion("0.8.0.0")]

internal sealed class Setup : Form
{
    readonly TextBox parent = new TextBox();
    readonly CheckBox shortcut = new CheckBox();
    readonly Button go = new Button(), choose = new Button();
    readonly Label note = new Label();
    readonly ProgressBar progress = new ProgressBar();
    string installed;
    bool working;
    const string Folder = "EnglishStudio-0.8.0";

    Label AddLine(string text, int y, int size, int height) {
        var label=new Label { Left=30, Top=y, Width=600, Height=height, Text=text,
            Font = new Font("Microsoft YaHei UI",size,size>11?FontStyle.Bold:FontStyle.Regular),
            ForeColor=Color.FromArgb(16,56,57) };
        Controls.Add(label); return label;
    }
    Setup() {
        Text="英语精听工作室 · 完整版安装向导";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize=new Size(666,480); Font=new Font("Microsoft YaHei UI",10);
        AutoScaleMode=AutoScaleMode.Dpi; FormBorderStyle=FormBorderStyle.FixedDialog;
        MaximizeBox=false; StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(247,250,249);
        AddLine("英语精听工作室　完整版",24,19,44);
        AddLine("Windows x64    /    0.8.0     ·     本地安装，程序不修改系统 PATH",73,10,30);
        AddLine("内含妙幕、逐词识别模型和视频制作工具。建议预留 6 GB 可用空间。\n精读讲解需要自行配置模型服务，平台投稿需要账号授权。",115,10,59);
        AddLine("安装到以下位置的新子目录  "+Folder,181,10,30);
        parent.SetBounds(30,217,488,36);
        parent.Text=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
        choose.SetBounds(532,212,98,36);choose.Text="浏览…";
        choose.Click+=delegate {
            using(var d=new FolderBrowserDialog{Description="选择安装位置，程序会自动创建独立子目录",SelectedPath=parent.Text}) {
                if(d.ShowDialog()==DialogResult.OK)parent.Text=d.SelectedPath;
            }
        };
        shortcut.SetBounds(30,262,445,32);shortcut.Text="在桌面创建快捷方式";shortcut.Checked=true;
        progress.SetBounds(30,309,600,12);
        note.SetBounds(30,336,603,57);note.Text="安装前将检查内置文件。请保持安装窗口打开。";
        go.SetBounds(438,406,192,44);go.Text="开始安装";go.BackColor=Color.FromArgb(10,97,79);
        go.FlatStyle=FlatStyle.Flat;go.ForeColor=Color.White;go.Click+=async delegate{await Run();};
        Controls.AddRange(new Control[]{parent,choose,shortcut,progress,note,go});
        FormClosing+=delegate(object s,FormClosingEventArgs e){if(working)e.Cancel=true;};
    }

    static void MakeLink(string dir) {
        string desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        string name=Path.Combine(desktop,"英语精听工作室.lnk");
        if(File.Exists(name)) name=Path.Combine(desktop,"英语精听工作室 0.8.0.lnk");
        if(File.Exists(name)) return;
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        dynamic link=shell.CreateShortcut(name);
        link.TargetPath=Path.Combine(dir,"EnglishStudio.exe");link.WorkingDirectory=dir;
        link.Description="英语精听工作室";link.Save();
    }

    async Task Run() {
        if(installed!=null){
            Process.Start(new ProcessStartInfo(Path.Combine(installed,"EnglishStudio.exe")){WorkingDirectory=installed,UseShellExecute=true});
            Close(); return;
        }
        working=true;parent.Enabled=choose.Enabled=go.Enabled=shortcut.Enabled=false;
        try {
            string dir=parent.Text.Trim();
            var feedback=new Progress<int>(x=>{
                progress.Value=x;note.Text=x<20?"正在校验安装包…":x<99?"正在安装程序、语音模型和制作组件…　"+x+"%":"正在检查启动文件…";
            });
            installed=await Task.Run(()=>Install(dir,feedback));
            string extra="";
            if(shortcut.Checked)try{MakeLink(installed);}catch{extra="未能创建快捷方式，请从程序目录启动。";}
            note.Text="安装完成。首次可直接使用本地转写和逐句听写。\n"+extra;
            progress.Value=100;go.Text="打开工作室";
        } catch(Exception e) {
            note.Text=e.Message;parent.Enabled=choose.Enabled=shortcut.Enabled=true;go.Text="重新安装";
        } finally {go.Enabled=true;working=false;}
    }

    static string Install(string parent,IProgress<int> report) {
        if(String.IsNullOrWhiteSpace(parent)||!Path.IsPathRooted(parent)||parent.StartsWith(@"\\"))
            throw new IOException("请选择可写入的本机绝对路径。");
        string root=Path.GetFullPath(parent);
        string final=Path.Combine(root,Folder);
        if(final.Length>98)throw new IOException("目录过长，请选用更短的安装路径。");
        if(Directory.Exists(final)||File.Exists(final))throw new IOException("目标版本已存在。请先使用已有程序，或改选其他安装位置。");
        if(new DriveInfo(Path.GetPathRoot(root)).AvailableFreeSpace<5L*1024*1024*1024)
            throw new IOException("可用空间不足，请选择另一个磁盘。");
        Directory.CreateDirectory(root);
        string temp=Path.Combine(root,".evs-"+Guid.NewGuid().ToString("N").Substring(0,10));
        if(Directory.Exists(temp))throw new IOException("临时目录已存在，请重试。");
        Directory.CreateDirectory(temp);
        string pack=Path.Combine(temp,"payload.zip");
        report.Report(3);
        using(var src=File.OpenRead(Application.ExecutablePath))
        using(var target=File.Open(pack,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.None)){
            if(src.Length<=Payload.Size)throw new InvalidDataException("安装包不完整，请重新获取。");
            src.Seek(-Payload.Size,SeekOrigin.End);src.CopyTo(target,1024*1024);
            target.Position=0;
            using(var sha=SHA256.Create()){
                var hash=BitConverter.ToString(sha.ComputeHash(target)).Replace("-","").ToLowerInvariant();
                if(hash!=Payload.Hash)throw new InvalidDataException("SHA-256 校验失败，请重新获取完整安装包。");
            }
            report.Report(20);target.Position=0;
            using(var zip=new ZipArchive(target,ZipArchiveMode.Read,true)) {
                int count=0,last=0;
                foreach(var entry in zip.Entries) {
                    string path=Path.GetFullPath(Path.Combine(temp,entry.FullName));
                    if(!path.StartsWith(temp+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||
                       entry.FullName.Contains(":")||entry.FullName.Contains("\\"))
                        throw new InvalidDataException("不支持的文件路径。");
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    if(entry.Name.Length>0)entry.ExtractToFile(path,false);
                    int current=20+78*(++count)/zip.Entries.Count;
                    if(current!=last){report.Report(current);last=current;}
                }
            }
        }
        File.Delete(pack);
        foreach(string name in new[]{"EnglishStudio.exe","app.py",@"runtime\python\python.exe",
                @"runtime\models\small\model.bin",@"runtime\smartsub\SmartSub.exe",@"dist\index.html",
                @"runtime\media\ffprobe.exe",@"runtime\node\node.exe",@"desktop\guide.html"})
            if(!File.Exists(Path.Combine(temp,name)))throw new InvalidDataException("缺少组件 "+name);
        if(!Path.GetFullPath(temp).StartsWith(root.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase) ||
           !Path.GetFullPath(final).StartsWith(root.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase))
            throw new IOException("无法确认安装位置。");
        report.Report(99);
        Directory.Move(temp,final);
        return final;
    }

    [STAThread]
    static int Main(string[] args){
        if(args.Length==2 && args[0]=="--test-install"){
            try{Install(args[1],new Progress<int>());return 0;}
            catch(Exception e){File.WriteAllText(Path.Combine(Path.GetTempPath(),"EVS-setup-test.log"),e.ToString());return 1;}
        }
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Setup());return 0;
    }
}
