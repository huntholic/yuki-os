// YUKI Machines: virtual machine presets and the exact command YUKI OS runs. Pure; unit-tested.
// osinfo ids are libosinfo short-ids (`osinfo-query os`). Minimums follow each vendor's published requirements.
export const OSES = [
  { id: 'yuki', name: 'YUKI OS', fam: 'Linux', osinfo: 'fedora-unknown', ram: 4, cpu: 2, disk: 40, uefi: true, get: 'Your own YUKI OS image' },
  { id: 'fedora', name: 'Fedora', fam: 'Linux', osinfo: 'fedora-unknown', ram: 4, cpu: 2, disk: 30, uefi: true, get: 'https://fedoraproject.org/workstation/download' },
  { id: 'ubuntu', name: 'Ubuntu', fam: 'Linux', osinfo: 'ubuntu-lts-latest', ram: 4, cpu: 2, disk: 30, uefi: true, get: 'https://ubuntu.com/download/desktop' },
  { id: 'mint', name: 'Linux Mint', fam: 'Linux', osinfo: 'linuxmint-unknown', ram: 4, cpu: 2, disk: 30, uefi: true, get: 'https://linuxmint.com/download.php' },
  { id: 'debian', name: 'Debian', fam: 'Linux', osinfo: 'debian-unknown', ram: 2, cpu: 2, disk: 25, uefi: true, get: 'https://www.debian.org/download' },
  { id: 'arch', name: 'Arch Linux', fam: 'Linux', osinfo: 'archlinux', ram: 2, cpu: 2, disk: 25, uefi: true, get: 'https://archlinux.org/download/' },
  { id: 'win11', name: 'Windows 11', fam: 'Windows', osinfo: 'win11', ram: 4, cpu: 2, disk: 64, uefi: true, tpm: true, get: 'https://www.microsoft.com/software-download/windows11', note: 'Needs a Windows licence to activate.' },
  { id: 'win10', name: 'Windows 10', fam: 'Windows', osinfo: 'win10', ram: 4, cpu: 2, disk: 50, uefi: true, get: 'https://www.microsoft.com/software-download/windows10', note: 'Needs a Windows licence. Support ended in October 2025.' },
  { id: 'chromeos', name: 'ChromeOS Flex', fam: 'Other', osinfo: 'linux2022', ram: 4, cpu: 2, disk: 32, uefi: true, get: 'https://chromeenterprise.google/os/chromeosflex/' },
  { id: 'freebsd', name: 'FreeBSD', fam: 'BSD', osinfo: 'freebsd14.0', ram: 2, cpu: 2, disk: 20, uefi: false, get: 'https://www.freebsd.org/where/' },
  { id: 'haiku', name: 'Haiku', fam: 'Other', osinfo: 'haiku-nightly', ram: 2, cpu: 2, disk: 16, uefi: false, get: 'https://www.haiku-os.org/get-haiku/' },
  { id: 'reactos', name: 'ReactOS', fam: 'Other', osinfo: 'reactos-unknown', ram: 1, cpu: 1, disk: 10, uefi: false, get: 'https://reactos.org/download/' },
  { id: 'other', name: 'Any other ISO', fam: 'Other', osinfo: 'linux2022', ram: 2, cpu: 2, disk: 20, uefi: true, get: 'Pick any .iso file' },
  { id: 'macos', name: 'macOS', fam: 'Apple', blocked: 'Apple’s licence lets macOS run in a virtual machine only on Apple hardware. YUKI won’t ship a workaround. On a Mac, use YUKI inside UTM or Parallels instead.' },
];

export const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'machine';
const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`;   // POSIX single-quote

/** Validate a machine config. Returns a list of problems in plain words (empty = fine). */
export function check(cfg, hostGB = 16) {
  const os = OSES.find(o => o.id === cfg.os), out = [];
  if (!os) return ['Pick an operating system.'];
  if (os.blocked) return [os.blocked];
  if (!String(cfg.name || '').trim()) out.push('Give the machine a name.');
  if (cfg.ram < os.ram) out.push(`${os.name} needs at least ${os.ram} GB of memory.`);
  if (cfg.ram > Math.max(1, hostGB - 2)) out.push(`Leave at least 2 GB for YUKI — use ${Math.max(1, hostGB - 2)} GB or less.`);
  if (cfg.disk < os.disk) out.push(`${os.name} needs a disk of at least ${os.disk} GB.`);
  if (cfg.cpu < 1 || cfg.cpu > 64) out.push('Use between 1 and 64 processors.');
  if (!cfg.iso) out.push('Choose the installer (.iso file).');
  return out;
}

/** The command YUKI OS runs to create the machine (yuki-vm wraps virt-install, per-user, no root). */
export function createCommand(cfg) {
  const os = OSES.find(o => o.id === cfg.os);
  return ['yuki-vm create', q(slug(cfg.name)), `--os ${os.osinfo}`, `--ram ${cfg.ram}`, `--cpus ${cfg.cpu}`, `--disk ${cfg.disk}`, `--iso ${q(cfg.iso)}`,
    os.uefi ? '--uefi' : '', os.tpm ? '--tpm' : '', cfg.share ? `--share ${q(cfg.share)}` : ''].filter(Boolean).join(' ');
}
