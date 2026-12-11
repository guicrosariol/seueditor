// Gera um executável PE32+ (Windows x64, console) mínimo de 2 KB sem precisar
// de compilador C. Imprime `textoStdout` no stdout e encerra com `codigoSaida`.
// Usado nos testes de motor/runtime no Windows (onde `shell: false` exige PE real)
// e nos testes de validação de cabeçalho PE do empacotador ZIP.

export function gerarPeStub(textoStdout: string, codigoSaida = 0): Buffer {
  const msg = Buffer.from(textoStdout, 'utf8');
  if (msg.length > 700) throw new Error(`pe-stub: texto grande demais (${msg.length} bytes).`);

  const buf = Buffer.alloc(0x800, 0);

  // DOS header
  buf.write('MZ', 0x00, 'ascii');
  buf.writeUInt32LE(0x40, 0x3c);

  // PE signature + COFF File Header (0x40..0x57)
  buf.write('PE\0\0', 0x40, 'ascii');
  buf.writeUInt16LE(0x8664, 0x44); // IMAGE_FILE_MACHINE_AMD64
  buf.writeUInt16LE(2, 0x46); // NumberOfSections
  buf.writeUInt16LE(0xf0, 0x54); // SizeOfOptionalHeader (PE32+)
  buf.writeUInt16LE(0x0022, 0x56); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE

  // Optional Header PE32+ (0x58..0x147)
  const opt = 0x58;
  buf.writeUInt16LE(0x020b, opt + 0); // Magic PE32+
  buf.writeUInt8(14, opt + 2); // MajorLinkerVersion
  buf.writeUInt32LE(0x200, opt + 4); // SizeOfCode
  buf.writeUInt32LE(0x400, opt + 8); // SizeOfInitializedData
  buf.writeUInt32LE(0x1000, opt + 16); // AddressOfEntryPoint
  buf.writeUInt32LE(0x1000, opt + 20); // BaseOfCode
  buf.writeBigUInt64LE(0x140000000n, opt + 24); // ImageBase
  buf.writeUInt32LE(0x1000, opt + 32); // SectionAlignment
  buf.writeUInt32LE(0x0200, opt + 36); // FileAlignment
  buf.writeUInt16LE(6, opt + 40); // MajorOperatingSystemVersion
  buf.writeUInt16LE(6, opt + 48); // MajorSubsystemVersion
  buf.writeUInt32LE(0x3000, opt + 56); // SizeOfImage
  buf.writeUInt32LE(0x0200, opt + 60); // SizeOfHeaders
  buf.writeUInt16LE(3, opt + 68); // Subsystem: WINDOWS_CUI
  buf.writeUInt16LE(0x8100, opt + 70); // NX_COMPAT | TERMINAL_SERVER_AWARE
  buf.writeBigUInt64LE(0x100000n, opt + 72); // SizeOfStackReserve
  buf.writeBigUInt64LE(0x1000n, opt + 80); // SizeOfStackCommit
  buf.writeBigUInt64LE(0x100000n, opt + 88); // SizeOfHeapReserve
  buf.writeBigUInt64LE(0x1000n, opt + 96); // SizeOfHeapCommit
  buf.writeUInt32LE(16, opt + 108); // NumberOfRvaAndSizes
  // DataDirectory[1]: Import Table (RVA 0x2000, 40 bytes)
  buf.writeUInt32LE(0x2000, opt + 112 + 8);
  buf.writeUInt32LE(40, opt + 112 + 12);
  // DataDirectory[12]: IAT (RVA 0x2048, 32 bytes)
  buf.writeUInt32LE(0x2048, opt + 112 + 96);
  buf.writeUInt32LE(32, opt + 112 + 100);

  // Section 0: .text (0x148..0x16f)
  buf.write('.text', 0x148, 'ascii');
  buf.writeUInt32LE(0x200, 0x148 + 8); // VirtualSize
  buf.writeUInt32LE(0x1000, 0x148 + 12); // VirtualAddress
  buf.writeUInt32LE(0x200, 0x148 + 16); // SizeOfRawData
  buf.writeUInt32LE(0x200, 0x148 + 20); // PointerToRawData
  buf.writeUInt32LE(0x60000020, 0x148 + 36); // CODE | EXECUTE | READ

  // Section 1: .idata (0x170..0x197)
  buf.write('.idata', 0x170, 'ascii');
  buf.writeUInt32LE(0x400, 0x170 + 8); // VirtualSize
  buf.writeUInt32LE(0x2000, 0x170 + 12); // VirtualAddress
  buf.writeUInt32LE(0x400, 0x170 + 16); // SizeOfRawData
  buf.writeUInt32LE(0x400, 0x170 + 20); // PointerToRawData
  buf.writeUInt32LE(0xc0000040, 0x170 + 36); // INITIALIZED_DATA | READ | WRITE

  // .idata em 0x400 (RVA 0x2000)
  buf.writeUInt32LE(0x2028, 0x400 + 0); // OriginalFirstThunk (ILT)
  buf.writeUInt32LE(0x2068, 0x400 + 12); // Name ("KERNEL32.dll")
  buf.writeUInt32LE(0x2048, 0x400 + 16); // FirstThunk (IAT)
  const rvasFuncoes = [0x2078n, 0x2088n, 0x2094n];
  rvasFuncoes.forEach((rva, i) => {
    buf.writeBigUInt64LE(rva, 0x428 + i * 8); // ILT
    buf.writeBigUInt64LE(rva, 0x448 + i * 8); // IAT
  });
  buf.write('KERNEL32.dll\0', 0x468, 'ascii');
  buf.write('GetStdHandle\0', 0x478 + 2, 'ascii');
  buf.write('WriteFile\0', 0x488 + 2, 'ascii');
  buf.write('ExitProcess\0', 0x494 + 2, 'ascii');
  msg.copy(buf, 0x500); // RVA 0x2100

  // .text em 0x200 (RVA 0x1000)
  let pos = 0x200;
  const rvaAtual = () => 0x1000 + (pos - 0x200);
  const bytes = (...bs: number[]) => {
    for (const b of bs) buf[pos++] = b;
  };
  const u32 = (v: number) => {
    buf.writeUInt32LE(v >>> 0, pos);
    pos += 4;
  };
  const i32 = (v: number) => {
    buf.writeInt32LE(v, pos);
    pos += 4;
  };
  const callRip = (alvoRva: number) => {
    // FF 15 <disp32> (6 bytes)
    bytes(0xff, 0x15);
    i32(alvoRva - (rvaAtual() + 4));
  };

  // sub rsp, 0x38 (alinha a pilha a 16 bytes + shadow space + 5º argumento)
  bytes(0x48, 0x83, 0xec, 0x38);
  if (msg.length > 0) {
    // mov ecx, -11 (STD_OUTPUT_HANDLE)
    bytes(0xb9);
    u32(0xfffffff5);
    // call [GetStdHandle] (IAT[0] = 0x2048)
    callRip(0x2048);
    // mov rcx, rax
    bytes(0x48, 0x89, 0xc1);
    // lea rdx, [rip + msg] (RVA 0x2100)
    bytes(0x48, 0x8d, 0x15);
    i32(0x2100 - (rvaAtual() + 4));
    // mov r8d, msg.length
    bytes(0x41, 0xb8);
    u32(msg.length);
    // lea r9, [rsp + 0x28] (&bytesWritten)
    bytes(0x4c, 0x8d, 0x4c, 0x24, 0x28);
    // mov qword ptr [rsp + 0x20], 0 (lpOverlapped = NULL)
    bytes(0x48, 0xc7, 0x44, 0x24, 0x20, 0x00, 0x00, 0x00, 0x00);
    // call [WriteFile] (IAT[1] = 0x2050)
    callRip(0x2050);
  }
  // mov ecx, codigoSaida
  bytes(0xb9);
  u32(codigoSaida);
  // call [ExitProcess] (IAT[2] = 0x2058)
  callRip(0x2058);

  return buf;
}
