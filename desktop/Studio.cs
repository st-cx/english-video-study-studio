using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("英语精听工作室")]
[assembly: System.Reflection.AssemblyVersion("0.8.0.0")]
[assembly: System.Reflection.AssemblyProduct("English Video Study Studio")]

internal sealed class Studio : Form
{
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static string At(string path) { return Path.Combine(Root, path); }
    readonly bool test, browserOnly;
    readonly Label state;
    readonly WebView2 view = new WebView2();
    readonly Panel content = new Panel();
    Process service;
    string home;
    int result = 1;
    bool closing;

    static void Open(string path) { Process.Start(new ProcessStartInfo(path) { UseShellExecute = true }); }
    static Button Nav(string title, Action click)
    {
        var b = new Button { Text=title, AutoSize=true, Height=34, FlatStyle=FlatStyle.Flat,
            ForeColor=Color.White, Padding=new Padding(8,0,8,0), Cursor=Cursors.Hand };
        b.FlatAppearance.BorderSize=0;
        b.FlatAppearance.MouseOverBackColor=Color.FromArgb(35,91,91);
        b.Click += delegate { click(); };
        return b;
    }
    Studio(string[] args)
    {
        test = Array.IndexOf(args,"--self-test") >= 0;
        browserOnly = Array.IndexOf(args,"--web") >= 0;
        Text = "英语精听工作室";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Microsoft YaHei UI", 10);
        BackColor = Color.FromArgb(245,247,245);
        MinimumSize = new Size(800,600);
        Size = new Size(Math.Min(1400,Screen.PrimaryScreen.WorkingArea.Width-48),
                        Math.Min(960,Screen.PrimaryScreen.WorkingArea.Height-52));
        StartPosition = FormStartPosition.CenterScreen;
        if (test) { ShowInTaskbar=false; Opacity=0; StartPosition=FormStartPosition.Manual; Location=new Point(-24000,-24000); }
        var bar = new FlowLayoutPanel { BackColor=Color.FromArgb(16,47,53), Padding=new Padding(8,3,0,0),
            Height=47, Dock=DockStyle.Top, WrapContents=false };
        bar.Controls.Add(Nav("工作室首页",delegate { if (home!=null && view.CoreWebView2!=null) view.Source=new Uri(home); }));
        bar.Controls.Add(Nav("网页学习 ↗",delegate { if(home!=null) Open(home); }));
        bar.Controls.Add(Nav("课程目录",delegate { Directory.CreateDirectory(At("outputs")); Open(At("outputs")); }));
        bar.Controls.Add(Nav("使用指南",delegate { Open(At(@"desktop\guide.html")); }));
        bar.Controls.Add(Nav("刷新",delegate {if(view.CoreWebView2!=null)view.Reload();}));
        state = new Label { Text="正在启动本机精听服务…", Dock=DockStyle.Fill, TextAlign=ContentAlignment.MiddleCenter };
        content.Dock=DockStyle.Fill;
        content.Controls.Add(state);
        Controls.Add(content); Controls.Add(bar);
        Shown += async delegate { await Launch(); };
        FormClosing += BeforeClose;
        FormClosed += delegate { Stop(); };
    }

    async Task Launch()
    {
        try {
            string exe=At(@"runtime\python\python.exe");
            if(!File.Exists(exe)) exe=At(@".venv\Scripts\python.exe");
            if(!File.Exists(exe)||!File.Exists(At(@"dist\index.html")))
                throw new InvalidOperationException("程序文件不完整，请完整解压或重新安装。");
            var start=new ProcessStartInfo(exe,"-B app.py --desktop") {
                WorkingDirectory=Root, UseShellExecute=false, CreateNoWindow=true,
                RedirectStandardOutput=true, RedirectStandardInput=true, RedirectStandardError=true,
                StandardOutputEncoding=Encoding.UTF8, StandardErrorEncoding=Encoding.UTF8
            };
            start.EnvironmentVariables["PYTHONUTF8"]="1";
            start.EnvironmentVariables["PYTHONNOUSERSITE"]="1";
            start.EnvironmentVariables["PYTHONPATH"]="";
            start.EnvironmentVariables["STUDIO_LISTEN_ONLY"]="0";
            start.EnvironmentVariables["ENGLISH_VIDEO_DATA_DIR"]=At(@"work\profile");
            start.EnvironmentVariables["PATH"]=At(@"runtime\media")+";"+At(@"runtime\node")+";"+
                At(@"runtime\smartsub\resources\app.asar.unpacked\node_modules\ffmpeg-static")+";"+start.EnvironmentVariables["PATH"];
            if(File.Exists(At(@"runtime\python\python.exe"))) {
                start.EnvironmentVariables["HF_HOME"]=At(@"work\models");
                start.EnvironmentVariables["TORCH_HOME"]=At(@"work\torch");
                start.EnvironmentVariables["NUMBA_CACHE_DIR"]=At(@"work\numba");
                if(String.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("SMARTSUB_CLI")))
                    start.EnvironmentVariables["SMARTSUB_DATA_DIR"]=At(@"work\smartsub-data");
            }
            service=Process.Start(start);
            service.ErrorDataReceived += delegate {};
            service.BeginErrorReadLine();
            var firstLine=new TaskCompletionSource<string>();
            service.OutputDataReceived += (sender, e) => firstLine.TrySetResult(e.Data);
            service.BeginOutputReadLine();
            var ready=firstLine.Task;
            if(await Task.WhenAny(ready,Task.Delay(45000))!=ready) throw new Exception("服务启动超时，请检查目录权限。");
            string line=await ready;
            int port;
            if(line==null||!line.StartsWith("STUDIO_READY ")||!Int32.TryParse(line.Substring(13),out port)||port<1024||port>65535)
                throw new Exception("本地服务启动失败，请检查安装目录和运行环境。");
            home="http://127.0.0.1:"+port+"/";
            state.Text="学习服务已就绪 · "+home+"\n关闭窗口将停止此份工作室。";
            if(browserOnly){Open(home);return;}
            var env=await CoreWebView2Environment.CreateAsync(null,At(@"work\WebView2"));
            view.Dock=DockStyle.Fill;
            content.Controls.Add(view);
            view.BringToFront();
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsWebMessageEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.NewWindowRequested += (s,e) => {
                e.Handled=true;
                if(e.Uri.StartsWith(home,StringComparison.Ordinal)) core.Navigate(e.Uri);
                else if(e.Uri.StartsWith("https://",StringComparison.OrdinalIgnoreCase)&&e.IsUserInitiated&&!test) Open(e.Uri);
            };
            core.NavigationStarting += (s,e) => {
                if(e.Uri.StartsWith(home,StringComparison.Ordinal))return;
                e.Cancel=true;
                if(e.IsUserInitiated&&e.Uri.StartsWith("https://",StringComparison.OrdinalIgnoreCase)&&!test)Open(e.Uri);
            };
            if(test) {
                var done=new TaskCompletionSource<bool>();
                core.NavigationCompleted+=(s,e)=>done.TrySetResult(e.IsSuccess);
                core.Navigate(home);
                if(await Task.WhenAny(done.Task,Task.Delay(30000))!=done.Task || !done.Task.Result) throw new Exception("UI could not load");
                for(int i=0;i<100;i++) {
                    string ok=await core.ExecuteScriptAsync("!!document.querySelector('.production-toggle')");
                    if(ok=="true"){ result=0; break; }
                    await Task.Delay(100);
                }
                Close();
            } else core.Navigate(home);
        } catch(Exception ex) {
            if(test) { result=2; File.WriteAllText(At(@"work\desktop-test.txt"),ex.GetType().Name+" "+ex.Message);Close();return; }
            view.Visible=false;
            state.Text=home==null?ex.Message:"桌面视图未载入。请安装 Microsoft Edge WebView2 或点击上方“网页学习”。";
            if(home!=null) Open(home);
        }
    }
    void BeforeClose(object sender, FormClosingEventArgs e)
    {
        if(test||closing||home==null||e.CloseReason!=CloseReason.UserClosing)return;
        try {
            var request=WebRequest.Create(home+"api/jobs");
            request.Proxy=null; request.Timeout=1300;
            using(var response=request.GetResponse())
            using(var reader=new StreamReader(response.GetResponseStream())) {
                var text=reader.ReadToEnd();
                if(text.Contains("\"status\": \"running\"") || text.Contains("\"status\": \"queued\"")) {
                    if(MessageBox.Show("仍有制作任务。退出会中断处理，下次启动将尝试从检查点继续。确定退出？",
                        Text,MessageBoxButtons.YesNo, MessageBoxIcon.Question)!=DialogResult.Yes) {e.Cancel=true;return;}
                }
            }
        } catch { }
        closing=true;
    }
    void Stop()
    {
        try { if(service!=null&&!service.HasExited){service.StandardInput.Close();if(!service.WaitForExit(4000))service.Kill();} }
        catch { }
    }
    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using(var mutex=new Mutex(true,@"Local\EnglishVideoStudy-"+Root.ToLowerInvariant().GetHashCode().ToString("X8"),out first)) {
            if(!first){if(Array.IndexOf(args,"--self-test")<0) MessageBox.Show("这份工作室已在运行，可从窗口顶部进入网页学习。","英语精听工作室");return 3;}
            using(var window=new Studio(args)){Application.Run(window);return window.test?window.result:0;}
        }
    }
}
