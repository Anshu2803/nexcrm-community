using System;
using System.Diagnostics;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Threading;
using System.Text.RegularExpressions;
using System.Reflection;

[assembly: AssemblyTitle("Nex CRM")]
[assembly: AssemblyProduct("Nex CRM Community")]
[assembly: AssemblyVersion("1.3.0.0")]

internal sealed class Launcher : ApplicationContext
{
    static readonly string Folder = AppDomain.CurrentDomain.BaseDirectory;
    const string MutexName = @"Local\NexCRM-Community-Launcher-4313";
    static Process Host(bool check)
    {
        string node = Path.Combine(Folder, "runtime", "node.exe");
        string app = Path.Combine(Folder, "app");
        if (!File.Exists(node) || !File.Exists(Path.Combine(app,"dist","index.html")) ||
            !File.Exists(Path.Combine(app,"windows","host.mjs")))
            throw new InvalidOperationException("Extract the entire ZIP first. Keep Nex CRM.exe with its runtime and app folders.");
        var start = new ProcessStartInfo(node, "windows/host.mjs" + (check ? " --self-test" : ""));
        start.WorkingDirectory = app;
        start.CreateNoWindow = true;
        start.UseShellExecute = false;
        start.RedirectStandardOutput = true;
        start.RedirectStandardInput = true;
        start.RedirectStandardError = true;
        start.EnvironmentVariables.Remove("NODE_OPTIONS");
        start.EnvironmentVariables.Remove("NODE_PATH");
        if(check) {
            start.EnvironmentVariables.Remove("NEX_DATA_DIR");
            start.EnvironmentVariables.Remove("NEX_RECORD_KEY");
        }
        start.EnvironmentVariables.Remove("NODE_COMPILE_CACHE");
        var process = new Process();
        process.StartInfo = start;
        return process;
    }

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length==1 && args[0]=="--self-test") {
            try {
                using(var test=Host(true)){
                    test.Start();
                    test.BeginErrorReadLine();
                    if(!test.WaitForExit(25000)){ test.Kill();return 4; }
                    return test.ExitCode==0 && test.StandardOutput.ReadLine()=="SELFTEST_OK" ? 0 : 3;
                }
            } catch {return 2;}
        }
        try {
            bool first;
            using (var signal = new EventWaitHandle(false,EventResetMode.AutoReset,MutexName,out first)){
                if (!first){signal.Set();return 0;}
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                using(var app = new Launcher(signal))Application.Run(app);
            }
            return 0;
        } catch(Exception ex) {
            MessageBox.Show(ex.Message,"Nex CRM",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }

    readonly NotifyIcon tray;
    readonly Process host;
    readonly System.Windows.Forms.Timer pulse;
    readonly Control dispatch = new Control();
    bool quitting=false;
    bool browser=false;
    int waiting=0;
    bool ready=false;
    Launcher(EventWaitHandle signal)
    {
        host=Host(false);
        var handle=dispatch.Handle;
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Nex CRM",null,(s,e)=>Open(false));
        menu.Items.Add("Open in browser",null,(s,e)=>Open(true));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quit Nex CRM and stop server",null,(s,e)=>ExitThread());
        tray = new NotifyIcon { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
            Text="Nex CRM - Starting",ContextMenuStrip=menu,Visible=true };
        tray.DoubleClick+=(s,e)=>Open(false);
        host.OutputDataReceived+=(s,e)=>{
            if(e.Data!=null&&!quitting&&dispatch.IsHandleCreated)
                dispatch.BeginInvoke(new Action<string>(Receive),e.Data);
        };
        host.Start();
        host.BeginErrorReadLine();
        host.BeginOutputReadLine();
        pulse=new System.Windows.Forms.Timer {Interval=350};
        pulse.Tick+=(s,e)=>{
            if(quitting)return;
            if(host.HasExited){Fail("The company server stopped. Check that the full ZIP is extracted and your data directory is accessible.");return;}
            if(!ready&&++waiting>80){Fail("The server took too long to start. Check the app folder and try again.");return;}
            if(signal.WaitOne(0))Open(false);
        };
        pulse.Start();
    }
    void Open(bool inBrowser){
        if(quitting||!ready||host.HasExited)return;
        browser=inBrowser;
        host.StandardInput.WriteLine("OPEN");
        host.StandardInput.Flush();
    }
    void Receive(string line){
        if(quitting)return;
        if(line=="PORT_BUSY"){Fail("Port 4313 is in use. If start.cmd is running, stop that instance first. No changes have been made to its data.");return;}
        if(!Regex.IsMatch(line,@"^OPEN http://127\.0\.0\.1:4313/(#setup=[A-Za-z0-9_-]{43})?$")){
            Fail("Unable to start the local CRM server.");return;
        }
        ready=true;
        tray.Text="Nex CRM - Double-click to open";
        string url=line.Substring(5);
        try {
            if(!browser){
                foreach(string folder in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                                               Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)}){
                    if(String.IsNullOrEmpty(folder))continue;
                    foreach(string app in new[]{@"Microsoft\Edge\Application\msedge.exe",@"Google\Chrome\Application\chrome.exe"}){
                        string file=Path.Combine(folder,app);
                        if(File.Exists(file)){
                            Process.Start(new ProcessStartInfo(file,"--app=\""+url+"\""){UseShellExecute=false});
                            return;
                        }
                    }
                }
            }
            Process.Start(new ProcessStartInfo(url){UseShellExecute=true});
        } catch {
            MessageBox.Show("Could not open the window. Right-click the Nex CRM tray icon and choose Open in browser.","Nex CRM");
        } finally {browser=false;}
    }
    void Fail(string message){
        if(quitting)return;
        pulse.Stop();
        MessageBox.Show(message,"Nex CRM",MessageBoxButtons.OK,MessageBoxIcon.Warning);
        ExitThread();
    }
    protected override void ExitThreadCore(){
        quitting=true;
        pulse.Stop();pulse.Dispose();
        tray.Visible=false;tray.Dispose();
        try{
            if(!host.HasExited){
                host.StandardInput.WriteLine("STOP");
                host.StandardInput.Close();
                if(!host.WaitForExit(4000))host.Kill();
            }
        } catch(InvalidOperationException){} catch(IOException){}
        host.Dispose();
        dispatch.Dispose();
        base.ExitThreadCore();
    }
}
