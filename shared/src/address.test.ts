import { expect, it } from 'vitest';
import { parseServerAddress } from './address';

it('reads the address of a server', () => {
  const at = (s: string) => parseServerAddress(s, 8092);
  expect(at('192.168.1.20')).toBe('http://192.168.1.20:8092');
  expect(at(' 192.168.1.20:18092/ ')).toBe('http://192.168.1.20:18092');
  expect(at('https://ski.example.ch')).toBe('https://ski.example.ch');
  expect(at('HTTP://Server:81')).toBe('http://server:81');
  for (const bad of ['', 'a b', 'javascript:alert(1)', 'file:///etc', 'user@host', 'host/pfad', 'host:0', 'host:70000', '-x', 'host?x']) expect(at(bad)).toBeNull();
});
