; ARVIKA Business Management Software — Phase 0 Inno Setup Script
; Active database is stored in %LOCALAPPDATA%\ARVIKA\data (NOT in install directory).
; Normal uninstall does NOT delete user data.

#define MyAppName "ARVIKA"
#define MyAppVersion "0.1.0"
#define MyAppPublisher "ARVIKA"
#define MyAppExeName "ARVIKA.cmd"

[Setup]
AppId={{8F6D6E4A-2A7E-4B1C-9B2E-ARVIKA0PHASE0}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
OutputDir=output
OutputBaseFilename=ARVIKA-Phase0-Setup
Compression=lzma2
SolidCompression=yes
PrivilegesRequired=lowest
UninstallDisplayName={#MyAppName}

[Files]
Source: "package\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Dirs]
Name: "{localappdata}\ARVIKA\data"; Flags: uninsneveruninstall
Name: "{localappdata}\ARVIKA\data\backups"; Flags: uninsneveruninstall

[Icons]
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch ARVIKA"; Flags: nowait postinstall skipifsilent
