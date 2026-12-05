// ZIP sin comprimir (PNG y MP4 ya lo están), generado al vuelo: un fichero en memoria cada vez.
import { readFile } from 'node:fs/promises';
import { crc32 } from 'node:zlib';

/** Fecha fija (1980-01-01) en formato DOS. */
const DOS_DATE = 0x21;

export async function* zip(files: { name: string; path: string }[]): AsyncGenerator<Buffer> {
  const central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const data = await readFile(file.path);
    const name = Buffer.from(file.name, 'utf8');
    // Campos comunes: versión, UTF-8, sin compresión, hora, fecha, CRC y tamaños.
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2);
    common.writeUInt16LE(DOS_DATE, 8);
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);

    const local = Buffer.concat([Buffer.from('504b0304', 'hex'), common, name]);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    common.copy(entry, 6);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + data.length;
    yield local;
    yield data;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  yield Buffer.concat([directory, end]);
}
