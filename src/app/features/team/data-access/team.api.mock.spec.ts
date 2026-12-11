import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { useInstantMocks } from '../../../../testing/mock-latency';
import { TEST_USER, signInForTest } from '../../../../testing/session';
import { AccessService } from '../../../core/auth/access.service';
import { storage } from '../../../core/storage/local-storage';
import { MockTeamApi } from './team.api.mock';

/** Resolves to the HTTP-like status of a failed call, or 0 when it succeeded. */
const status = (call: Promise<unknown>) =>
  call.then(
    () => 0,
    (e: { status: number }) => e.status,
  );

describe('MockTeamApi', () => {
  useInstantMocks();
  let api: MockTeamApi;
  let access: AccessService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        MockTeamApi,
        signInForTest('owner'),
      ],
    });
    api = TestBed.inject(MockTeamApi);
    access = TestBed.inject(AccessService);
  });

  afterEach(() => localStorage.clear());

  const get = () => firstValueFrom(api.get());

  it('lists the session user as owner, with 8 seats used and no limit', async () => {
    const team = await get();
    expect(team.members[0]).toMatchObject({
      id: TEST_USER.id,
      email: TEST_USER.email,
      role: 'owner',
    });
    expect(team.members).toHaveLength(6);
    expect(team.invites).toHaveLength(2);
    expect(team.seats).toEqual({ used: 8, limit: null });
  });

  describe('invite', () => {
    it('adds a pending invitation that holds a seat', async () => {
      const team = await firstValueFrom(
        api.invite({ email: '  New.Person@Example.com ', role: 'viewer' }),
      );
      const invite = team.invites.find((i) => i.email === 'new.person@example.com');
      expect(invite).toMatchObject({ role: 'viewer', invitedBy: TEST_USER.name });
      expect(new Date(invite!.expiresAt).getTime()).toBeGreaterThan(Date.now());
      expect(team.seats.used).toBe(9);
    });

    it('rejects people who are already members or already invited (409)', async () => {
      expect(
        await status(
          firstValueFrom(api.invite({ email: 'PRIYA.raman@emporia.app', role: 'staff' })),
        ),
      ).toBe(409);
      expect(
        await status(firstValueFrom(api.invite({ email: TEST_USER.email, role: 'staff' }))),
      ).toBe(409);
      expect(
        await status(
          firstValueFrom(api.invite({ email: 'jordan.lee@emporia.app', role: 'staff' })),
        ),
      ).toBe(409);
    });

    it('rejects an invalid email and the owner role (422)', async () => {
      expect(
        await status(firstValueFrom(api.invite({ email: 'not-an-email', role: 'staff' }))),
      ).toBe(422);
      expect(
        await status(
          firstValueFrom(api.invite({ email: 'boss@example.com', role: 'owner' as 'admin' })),
        ),
      ).toBe(422);
    });

    it('changes a member role', async () => {
      const team = await firstValueFrom(api.updateMember('mem_sofia', { role: 'admin' }));
      expect(team.members.find((m) => m.id === 'mem_sofia')?.role).toBe('admin');
    });

    it('refuses to change or remove the owner, or to give the owner role (422)', async () => {
      expect(await status(firstValueFrom(api.updateMember(TEST_USER.id, { role: 'admin' })))).toBe(
        422,
      );
      expect(await status(firstValueFrom(api.removeMember(TEST_USER.id)))).toBe(422);
      expect(
        await status(firstValueFrom(api.updateMember('mem_sofia', { role: 'owner' as 'admin' }))),
      ).toBe(422);
    });

    it('answers 404 for unknown members and invitations', async () => {
      expect(await status(firstValueFrom(api.updateMember('mem_nobody', { role: 'viewer' })))).toBe(
        404,
      );
      expect(await status(firstValueFrom(api.removeMember('mem_nobody')))).toBe(404);
      expect(await status(firstValueFrom(api.resendInvite('inv_nobody')))).toBe(404);
      expect(await status(firstValueFrom(api.revokeInvite('inv_nobody')))).toBe(404);
    });

    it('removing a member frees a seat', async () => {
      const team = await firstValueFrom(api.removeMember('mem_lukas'));
      expect(team.members.some((m) => m.id === 'mem_lukas')).toBe(false);
      expect(team.seats.used).toBe(7);
    });

    it('resending an invitation renews its expiry, even for an expired one', async () => {
      const before = (await get()).invites.find((i) => i.id === 'inv_emma')!;
      expect(new Date(before.expiresAt).getTime()).toBeLessThan(Date.now());
      const after = (await firstValueFrom(api.resendInvite('inv_emma'))).invites.find(
        (i) => i.id === 'inv_emma',
      )!;
      expect(new Date(after.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it('revoking an invitation removes it and frees its seat', async () => {
      const team = await firstValueFrom(api.revokeInvite('inv_jordan'));
      expect(team.invites.map((i) => i.id)).toEqual(['inv_emma']);
      expect(team.seats.used).toBe(7);
    });
  });

  describe('permissions', () => {
    it.each(['staff', 'viewer'] as const)(
      'a %s gets 403 on every change but can still read',
      async (role) => {
        access.setPreview(role);
        expect(
          await status(firstValueFrom(api.invite({ email: 'x@example.com', role: 'viewer' }))),
        ).toBe(403);
        expect(await status(firstValueFrom(api.resendInvite('inv_jordan')))).toBe(403);
        expect(await status(firstValueFrom(api.revokeInvite('inv_jordan')))).toBe(403);
        expect(
          await status(firstValueFrom(api.updateMember('mem_sofia', { role: 'viewer' }))),
        ).toBe(403);
        expect(await status(firstValueFrom(api.removeMember('mem_sofia')))).toBe(403);
        expect((await get()).members.length).toBe(6);
      },
    );

    it('an admin can manage the team', async () => {
      access.setPreview('admin');
      expect(await status(firstValueFrom(api.updateMember('mem_sofia', { role: 'viewer' })))).toBe(
        0,
      );
    });
  });
});
