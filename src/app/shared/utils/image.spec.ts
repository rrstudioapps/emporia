import { avatarFileError } from './image';

describe('avatarFileError', () => {
  it('accepts common image types up to 5 MB', () => {
    expect(avatarFileError({ type: 'image/png', size: 1024 })).toBeNull();
    expect(avatarFileError({ type: 'image/webp', size: 5 * 1024 * 1024 })).toBeNull();
  });

  it('rejects other types and large files', () => {
    expect(avatarFileError({ type: 'image/gif', size: 1024 })).toMatch(/PNG, JPG or WebP/);
    expect(avatarFileError({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});
