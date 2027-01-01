// Pede ao Windows Hello (impressão digital, rosto ou PIN) que assine um desafio. Não vê nem recebe dados da app.
// Uso: hello.exe ver | criar NOME DESAFIO | assinar NOME DESAFIO | apagar NOME
using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using Windows.Security.Credentials;
using Windows.Security.Cryptography;
using Windows.Security.Cryptography.Core;
using Windows.Storage.Streams;

static class Programa {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string classe, string titulo);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr janela);

  // O pedido do Windows pode abrir atrás da app
  static void TrazerParaAFrente() {
    for (int i = 0; i < 20; i++) {
      Thread.Sleep(250);
      IntPtr j = FindWindow("Credential Dialog Xaml Host", null);
      if (j != IntPtr.Zero) { SetForegroundWindow(j); return; }
    }
  }
  static string B64(IBuffer b) { return CryptographicBuffer.EncodeToBase64String(b); }
  static int Falha(KeyCredentialStatus s) { Console.Error.WriteLine(s); return s == KeyCredentialStatus.UserCanceled || s == KeyCredentialStatus.UserPrefersPassword ? 2 : 3; }

  static async Task<int> Correr(string[] a) {
    if (a[0] == "ver") { Console.WriteLine(await KeyCredentialManager.IsSupportedAsync() ? "sim" : "nao"); return 0; }
    if (a[0] == "apagar") { await KeyCredentialManager.DeleteAsync(a[1]); return 0; }
    var frente = new Thread(TrazerParaAFrente); frente.IsBackground = true; frente.Start();
    KeyCredentialRetrievalResult r = a[0] == "criar"
      ? await KeyCredentialManager.RequestCreateAsync(a[1], KeyCredentialCreationOption.ReplaceExisting)
      : await KeyCredentialManager.OpenAsync(a[1]);
    if (r.Status != KeyCredentialStatus.Success) return Falha(r.Status);
    KeyCredentialOperationResult s = await r.Credential.RequestSignAsync(CryptographicBuffer.DecodeFromBase64String(a[2]));
    if (s.Status != KeyCredentialStatus.Success) return Falha(s.Status);
    Console.WriteLine(B64(s.Result));
    Console.WriteLine(B64(r.Credential.RetrievePublicKey(CryptographicPublicKeyBlobType.X509SubjectPublicKeyInfo)));
    return 0;
  }
  static int Main(string[] a) {
    try { return Correr(a).GetAwaiter().GetResult(); }
    catch (Exception e) { Console.Error.WriteLine(e.GetType().Name + " 0x" + e.HResult.ToString("X8")); return 1; }
  }
}
