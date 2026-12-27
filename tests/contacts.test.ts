import { expect, test } from 'vitest';
import { dialable, emailAddress, telegramName, webLink, whatsappName } from '@/components/client';

test('numbers from a contact list become full numbers', () => {
  expect(dialable('098765 43210')).toBe('919876543210');
  expect(dialable('+65 9123 4567')).toBe('6591234567');
  expect(dialable('1234')).toBeNull();
});
test('usernames lose the @ or the link around them', () => {
  expect(whatsappName('@appa.home')).toBe('appa.home');
  expect(whatsappName('12345')).toBeNull();
  expect(telegramName('https://t.me/appa_home')).toBe('appa_home');
  expect(telegramName('appa home')).toBeNull();
});
test('only real web links and plain addresses are opened', () => {
  expect(webLink('instagram.com/appa')?.href).toBe('https://instagram.com/appa');
  expect(webLink('javascript:alert(1)')).toBeNull();
  expect(webLink('http://example.com')).toBeNull();
  expect(emailAddress('appa@example.com')).toBe('appa@example.com');
  expect(emailAddress('a@example.com?bcc=b@example.com')).toBeNull();
});
