; The Windows installer: Guiderr with its own Node.js, run as a service by WinSW. Built by build.ps1, which gives
; AppVersion and Stage (the folder with the files to install).
;
; Program files:  {autopf}\Guiderr               replaced by updates
; Data:           {commonappdata}\Guiderr\data    kept by updates, and by uninstalling unless the user says otherwise
; Settings:       {commonappdata}\Guiderr\guiderr.env
;
; Unattended: Guiderr-Setup-x.y.z.exe /VERYSILENT /PORT=3000
#ifndef AppVersion
  #error Run build.ps1 instead of compiling this file directly
#endif
#define ServiceName "Guiderr"
#define ServiceExe "{app}\guiderr-service.exe"

[Setup]
AppId={{7D0B6E0C-52C8-4B0B-9C5B-3B1E4B6B6C11}
AppName=Guiderr
AppVersion={#AppVersion}
VersionInfoVersion={#AppVersion}
AppPublisher=Emigrante
AppPublisherURL=https://github.com/Emigrante/guiderr
DefaultDirName={autopf}\Guiderr
DisableProgramGroupPage=yes
DisableDirPage=auto
PrivilegesRequired=admin
MinVersion=10.0.14393
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputBaseFilename=Guiderr-Setup-{#AppVersion}
SetupIconFile=guiderr.ico
UninstallDisplayIcon={app}\guiderr.ico
LicenseFile={#Stage}\LICENSE
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
CloseApplications=no
SetupLogging=yes

; The names are Guiderr's language codes: the language chosen here becomes the system language.
[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "no"; MessagesFile: "compiler:Languages\Norwegian.isl"
Name: "sv"; MessagesFile: "compiler:Languages\Swedish.isl"
Name: "da"; MessagesFile: "compiler:Languages\Danish.isl"
Name: "fi"; MessagesFile: "compiler:Languages\Finnish.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
Name: "it"; MessagesFile: "compiler:Languages\Italian.isl"
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"
Name: "nl"; MessagesFile: "compiler:Languages\Dutch.isl"
Name: "pl"; MessagesFile: "compiler:Languages\Polish.isl"

[CustomMessages]
en.PortTitle=Port
en.PortText=Guiderr is opened in the browser at http://localhost:port, and from other devices at the address of this PC.
en.PortLabel=Port:
en.PortWrong=Enter a port between 1 and 65535.
en.PortTaken=Something else on this PC already answers on port %1. Use it anyway?
en.Firewall=Allow other devices on private networks to open Guiderr (Windows Firewall)
en.StartFailed=Guiderr was installed, but does not answer on port %1 yet. The reason is usually in the logs in %2.
en.KeepData=Do you also want to delete all Guiderr data (users, wishes and settings)?%n%nChoose No to keep it for a later installation.
en.OpenGuiderr=Open Guiderr
no.PortTitle=Port
no.PortText=Guiderr åpnes i nettleseren på http://localhost:port, og fra andre enheter på adressen til denne PC-en.
no.PortLabel=Port:
no.PortWrong=Skriv inn en port mellom 1 og 65535.
no.PortTaken=Noe annet på denne PC-en svarer allerede på port %1. Vil du bruke den likevel?
no.Firewall=La andre enheter på private nettverk åpne Guiderr (Windows-brannmuren)
no.StartFailed=Guiderr ble installert, men svarer ikke på port %1 ennå. Årsaken står som regel i loggene i %2.
no.KeepData=Vil du også slette alle data i Guiderr (brukere, ønsker og innstillinger)?%n%nVelg Nei for å beholde dem til en senere installasjon.
no.OpenGuiderr=Åpne Guiderr
sv.PortTitle=Port
sv.PortText=Guiderr öppnas i webbläsaren på http://localhost:port, och från andra enheter på den här datorns adress.
sv.PortLabel=Port:
sv.PortWrong=Ange en port mellan 1 och 65535.
sv.PortTaken=Något annat på datorn svarar redan på port %1. Vill du använda den ändå?
sv.Firewall=Låt andra enheter på privata nätverk öppna Guiderr (Windows-brandväggen)
sv.StartFailed=Guiderr installerades men svarar inte på port %1 ännu. Orsaken står oftast i loggarna i %2.
sv.KeepData=Vill du även ta bort alla data i Guiderr (användare, önskemål och inställningar)?%n%nVälj Nej för att behålla dem till en senare installation.
sv.OpenGuiderr=Öppna Guiderr
da.PortTitle=Port
da.PortText=Guiderr åbnes i browseren på http://localhost:port, og fra andre enheder på denne pc’s adresse.
da.PortLabel=Port:
da.PortWrong=Angiv en port mellem 1 og 65535.
da.PortTaken=Noget andet på denne pc svarer allerede på port %1. Vil du bruge den alligevel?
da.Firewall=Lad andre enheder på private netværk åbne Guiderr (Windows Firewall)
da.StartFailed=Guiderr blev installeret, men svarer endnu ikke på port %1. Årsagen står som regel i logfilerne i %2.
da.KeepData=Vil du også slette alle data i Guiderr (brugere, ønsker og indstillinger)?%n%nVælg Nej for at beholde dem til en senere installation.
da.OpenGuiderr=Åbn Guiderr
fi.PortTitle=Portti
fi.PortText=Guiderr avataan selaimessa osoitteessa http://localhost:portti ja muilta laitteilta tämän tietokoneen osoitteessa.
fi.PortLabel=Portti:
fi.PortWrong=Anna portti väliltä 1–65535.
fi.PortTaken=Jokin muu tällä tietokoneella vastaa jo portissa %1. Käytetäänkö sitä silti?
fi.Firewall=Salli muiden yksityisverkkojen laitteiden avata Guiderr (Windowsin palomuuri)
fi.StartFailed=Guiderr asennettiin, mutta se ei vielä vastaa portissa %1. Syy löytyy yleensä lokeista kansiosta %2.
fi.KeepData=Haluatko poistaa myös kaikki Guiderrin tiedot (käyttäjät, toiveet ja asetukset)?%n%nValitse Ei, jos haluat säilyttää ne myöhempää asennusta varten.
fi.OpenGuiderr=Avaa Guiderr
de.PortTitle=Port
de.PortText=Guiderr wird im Browser unter http://localhost:Port geöffnet, von anderen Geräten unter der Adresse dieses PCs.
de.PortLabel=Port:
de.PortWrong=Gib einen Port zwischen 1 und 65535 ein.
de.PortTaken=Auf diesem PC antwortet bereits etwas anderes auf Port %1. Trotzdem verwenden?
de.Firewall=Anderen Geräten in privaten Netzwerken erlauben, Guiderr zu öffnen (Windows-Firewall)
de.StartFailed=Guiderr wurde installiert, antwortet aber noch nicht auf Port %1. Der Grund steht meist in den Protokollen in %2.
de.KeepData=Sollen auch alle Guiderr-Daten (Benutzer, Wünsche und Einstellungen) gelöscht werden?%n%nWähle Nein, um sie für eine spätere Installation zu behalten.
de.OpenGuiderr=Guiderr öffnen
fr.PortTitle=Port
fr.PortText=Guiderr s’ouvre dans le navigateur à l’adresse http://localhost:port, et depuis d’autres appareils à l’adresse de ce PC.
fr.PortLabel=Port :
fr.PortWrong=Saisissez un port entre 1 et 65535.
fr.PortTaken=Un autre programme de ce PC répond déjà sur le port %1. L’utiliser quand même ?
fr.Firewall=Autoriser les autres appareils des réseaux privés à ouvrir Guiderr (pare-feu Windows)
fr.StartFailed=Guiderr a été installé, mais ne répond pas encore sur le port %1. La raison se trouve en général dans les journaux de %2.
fr.KeepData=Voulez-vous aussi supprimer toutes les données de Guiderr (utilisateurs, souhaits et réglages) ?%n%nChoisissez Non pour les garder pour une installation ultérieure.
fr.OpenGuiderr=Ouvrir Guiderr
es.PortTitle=Puerto
es.PortText=Guiderr se abre en el navegador en http://localhost:puerto, y desde otros dispositivos en la dirección de este PC.
es.PortLabel=Puerto:
es.PortWrong=Introduce un puerto entre 1 y 65535.
es.PortTaken=Otro programa de este PC ya responde en el puerto %1. ¿Usarlo de todos modos?
es.Firewall=Permitir que otros dispositivos de redes privadas abran Guiderr (Firewall de Windows)
es.StartFailed=Guiderr se ha instalado, pero aún no responde en el puerto %1. El motivo suele estar en los registros de %2.
es.KeepData=¿Quieres eliminar también todos los datos de Guiderr (usuarios, solicitudes y ajustes)?%n%nElige No para conservarlos para una instalación posterior.
es.OpenGuiderr=Abrir Guiderr
it.PortTitle=Porta
it.PortText=Guiderr si apre nel browser all’indirizzo http://localhost:porta, e da altri dispositivi all’indirizzo di questo PC.
it.PortLabel=Porta:
it.PortWrong=Inserisci una porta tra 1 e 65535.
it.PortTaken=Un altro programma su questo PC risponde già sulla porta %1. Usarla comunque?
it.Firewall=Consenti ad altri dispositivi delle reti private di aprire Guiderr (Windows Firewall)
it.StartFailed=Guiderr è stato installato, ma non risponde ancora sulla porta %1. Il motivo si trova di solito nei log in %2.
it.KeepData=Vuoi eliminare anche tutti i dati di Guiderr (utenti, richieste e impostazioni)?%n%nScegli No per conservarli per un’installazione futura.
it.OpenGuiderr=Apri Guiderr
pt.PortTitle=Porta
pt.PortText=O Guiderr abre no navegador em http://localhost:porta, e em outros dispositivos no endereço deste PC.
pt.PortLabel=Porta:
pt.PortWrong=Digite uma porta entre 1 e 65535.
pt.PortTaken=Outro programa neste PC já responde na porta %1. Usar mesmo assim?
pt.Firewall=Permitir que outros dispositivos em redes privadas abram o Guiderr (Firewall do Windows)
pt.StartFailed=O Guiderr foi instalado, mas ainda não responde na porta %1. O motivo costuma estar nos logs em %2.
pt.KeepData=Deseja excluir também todos os dados do Guiderr (usuários, pedidos e configurações)?%n%nEscolha Não para mantê-los para uma instalação futura.
pt.OpenGuiderr=Abrir o Guiderr
nl.PortTitle=Poort
nl.PortText=Guiderr wordt in de browser geopend op http://localhost:poort, en vanaf andere apparaten op het adres van deze pc.
nl.PortLabel=Poort:
nl.PortWrong=Voer een poort in tussen 1 en 65535.
nl.PortTaken=Iets anders op deze pc antwoordt al op poort %1. Toch gebruiken?
nl.Firewall=Andere apparaten op privénetwerken toestaan Guiderr te openen (Windows Firewall)
nl.StartFailed=Guiderr is geïnstalleerd, maar antwoordt nog niet op poort %1. De reden staat meestal in de logboeken in %2.
nl.KeepData=Wil je ook alle gegevens van Guiderr (gebruikers, wensen en instellingen) verwijderen?%n%nKies Nee om ze te bewaren voor een latere installatie.
nl.OpenGuiderr=Guiderr openen
pl.PortTitle=Port
pl.PortText=Guiderr otwiera się w przeglądarce pod adresem http://localhost:port, a na innych urządzeniach pod adresem tego komputera.
pl.PortLabel=Port:
pl.PortWrong=Podaj port od 1 do 65535.
pl.PortTaken=Inny program na tym komputerze już odpowiada na porcie %1. Użyć go mimo to?
pl.Firewall=Zezwól innym urządzeniom w sieciach prywatnych na otwieranie Guiderr (Zapora systemu Windows)
pl.StartFailed=Guiderr został zainstalowany, ale jeszcze nie odpowiada na porcie %1. Przyczyna jest zwykle w dziennikach w %2.
pl.KeepData=Czy usunąć także wszystkie dane Guiderr (użytkowników, prośby i ustawienia)?%n%nWybierz Nie, aby zachować je na potrzeby późniejszej instalacji.
pl.OpenGuiderr=Otwórz Guiderr

[Tasks]
Name: firewall; Description: "{cm:Firewall}"

; Files an older version had and this one does not must not stay behind.
[InstallDelete]
Type: filesandordirs; Name: "{app}\app"

[Files]
Source: "{#Stage}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "guiderr.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Guiderr"; Filename: "http://localhost:{code:GetPort}"; IconFilename: "{app}\guiderr.ico"

[Run]
Filename: "http://localhost:{code:GetPort}"; Description: "{cm:OpenGuiderr}"; Flags: postinstall shellexec nowait skipifsilent runasoriginaluser

[UninstallDelete]
Type: filesandordirs; Name: "{app}\app"

[Code]
var
  PortPage: TInputQueryWizardPage;
  PortBefore: String;

function DataRoot: String;
begin
  Result := ExpandConstant('{commonappdata}\Guiderr');
end;

function EnvFile: String;
begin
  Result := DataRoot + '\guiderr.env';
end;

function RunHidden(const FileName, Params: String): Integer;
begin
  if not Exec(FileName, Params, '', SW_HIDE, ewWaitUntilTerminated, Result) then
    Result := -1;
  Log(Format('%s %s -> %d', [FileName, Params, Result]));
end;

function Sys(const Name: String): String;
begin
  Result := ExpandConstant('{sys}\') + Name;
end;

function ServiceExists: Boolean;
begin
  Result := RunHidden(Sys('sc.exe'), 'query {#ServiceName}') = 0;
end;

{ Stops the service and waits until it has let go of its files. }
function StopService: Boolean;
var
  I: Integer;
begin
  Result := True;
  if not ServiceExists then
    Exit;
  RunHidden(Sys('sc.exe'), 'stop {#ServiceName}');
  for I := 1 to 60 do
  begin
    if RunHidden(Sys('cmd.exe'), '/c sc query {#ServiceName} | find "STOPPED"') = 0 then
      Exit;
    Sleep(500);
  end;
  Result := False;
end;

{ The port in the settings file, or empty. }
function SavedPort: String;
var
  Lines: TArrayOfString;
  I: Integer;
begin
  Result := '';
  if LoadStringsFromFile(EnvFile, Lines) then
    for I := 0 to GetArrayLength(Lines) - 1 do
      if Pos('PORT=', Trim(Lines[I])) = 1 then
        Result := Trim(Copy(Trim(Lines[I]), 6, 20));
end;

function GetPort(Param: String): String;
begin
  Result := Trim(PortPage.Values[0]);
end;

function ValidPort(const Port: String): Boolean;
var
  N: Integer;
begin
  N := StrToIntDef(Port, 0);
  Result := (N >= 1) and (N <= 65535) and (IntToStr(N) = Port);
end;

{ Does a web server answer on this port? Path is what to ask for; an empty Expect takes any answer. }
function Answers(const Port, Path, Expect: String): Boolean;
var
  Http: Variant;
begin
  Result := False;
  try
    Http := CreateOleObject('WinHttp.WinHttpRequest.5.1');
    Http.SetTimeouts(1000, 1000, 2000, 2000);
    Http.SetProxy(1);
    Http.Open('GET', 'http://127.0.0.1:' + Port + Path, False);
    Http.Send;
    Result := (Expect = '') or (Pos(Expect, String(Http.ResponseText)) > 0);
  except
    { No answer. }
  end;
end;

procedure InitializeWizard;
begin
  PortPage := CreateInputQueryPage(wpSelectDir, CustomMessage('PortTitle'), '', CustomMessage('PortText'));
  PortPage.Add(CustomMessage('PortLabel'), False);
  PortBefore := SavedPort;
  if ValidPort(PortBefore) then
    PortPage.Values[0] := PortBefore
  else
    PortPage.Values[0] := '3000';
  if ExpandConstant('{param:PORT}') <> '' then
    PortPage.Values[0] := ExpandConstant('{param:PORT}');
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  Port: String;
begin
  Result := True;
  if CurPageID <> PortPage.ID then
    Exit;
  Port := GetPort('');
  if not ValidPort(Port) then
  begin
    SuppressibleMsgBox(CustomMessage('PortWrong'), mbError, MB_OK, IDOK);
    Result := False;
  end
  else if (Port <> PortBefore) and Answers(Port, '/', '') then
    Result := SuppressibleMsgBox(FmtMessage(CustomMessage('PortTaken'), [Port]), mbConfirmation, MB_YESNO, IDNO) = IDYES;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if not StopService then
    Result := 'The Guiderr service could not be stopped.';
end;

{ Writes the port, and leaves everything else in the settings file as it is. }
procedure SaveSettings;
var
  Lines: TArrayOfString;
  I, N: Integer;
  Found: Boolean;
begin
  if not LoadStringsFromFile(EnvFile, Lines) then
  begin
    SetArrayLength(Lines, 4);
    Lines[0] := '# Settings for the Guiderr service. Restart the service "Guiderr" after a change.';
    Lines[1] := '# All settings: https://github.com/Emigrante/guiderr/blob/main/docs/GUIDE.md#environment-variables';
    Lines[2] := 'PORT=' + GetPort('');
    Lines[3] := 'GUIDERR_LANGUAGE=' + ActiveLanguage;
  end
  else
  begin
    Found := False;
    N := GetArrayLength(Lines);
    for I := 0 to N - 1 do
      if Pos('PORT=', Trim(Lines[I])) = 1 then
      begin
        Lines[I] := 'PORT=' + GetPort('');
        Found := True;
      end;
    if not Found then
    begin
      SetArrayLength(Lines, N + 1);
      Lines[N] := 'PORT=' + GetPort('');
    end;
  end;
  if not SaveStringsToFile(EnvFile, Lines, False) then
    RaiseException('Could not write ' + EnvFile);
end;

procedure Require(const What: String; Code: Integer);
begin
  if Code <> 0 then
    RaiseException(Format('%s failed (%d).', [What, Code]));
end;

procedure InstallService;
var
  I: Integer;
begin
  ForceDirectories(DataRoot + '\data');
  ForceDirectories(DataRoot + '\logs');
  SaveSettings;
  if not ServiceExists then
    Require('Creating the service', RunHidden(ExpandConstant('{#ServiceExe}'), 'install'));
  { An account of its own with no other rights on the PC, rather than one with full access. }
  Require('Setting the service account', RunHidden(Sys('sc.exe'), 'config {#ServiceName} obj= "NT SERVICE\{#ServiceName}"'));
  { The data holds encrypted keys and the key to them: only administrators and the service may read it. }
  Require('Protecting the data folder', RunHidden(Sys('icacls.exe'), '"' + DataRoot + '" /inheritance:r /grant:r ' +
    '*S-1-5-18:(OI)(CI)F *S-1-5-32-544:(OI)(CI)F "NT SERVICE\{#ServiceName}:(OI)(CI)M"'));

  RunHidden(Sys('netsh.exe'), 'advfirewall firewall delete rule name="Guiderr"');
  if WizardIsTaskSelected('firewall') then
    RunHidden(Sys('netsh.exe'), 'advfirewall firewall add rule name="Guiderr" dir=in action=allow protocol=TCP profile=private,domain ' +
      'localport=' + GetPort('') + ' program="' + ExpandConstant('{app}\node\node.exe') + '"');

  RunHidden(Sys('sc.exe'), 'start {#ServiceName}');
  for I := 1 to 30 do
  begin
    if Answers(GetPort(''), '/api/health', '"status":"ok"') then
      Exit;
    Sleep(1000);
  end;
  SuppressibleMsgBox(FmtMessage(CustomMessage('StartFailed'), [GetPort(''), DataRoot + '\logs']), mbError, MB_OK, IDOK);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    InstallService;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
  begin
    StopService;
    RunHidden(ExpandConstant('{#ServiceExe}'), 'uninstall');
    RunHidden(Sys('netsh.exe'), 'advfirewall firewall delete rule name="Guiderr"');
  end;
  if (CurUninstallStep = usPostUninstall) and DirExists(DataRoot) then
    if SuppressibleMsgBox(CustomMessage('KeepData'), mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES then
      DelTree(DataRoot, True, True, True);
end;
