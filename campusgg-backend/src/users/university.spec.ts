import {
  knownUniversityFromEmail,
  privateUniversityFromEmail,
} from './university';

describe('account university', () => {
  it('resolves school names across letter case, aliases and department subdomains', () => {
    for (const lookup of [
      knownUniversityFromEmail,
      privateUniversityFromEmail,
    ]) {
      expect(lookup('  Player+Games@CS.PURDUE.EDU ')).toBe('Purdue University');
      expect(lookup('player@iu.edu')).toBe('Indiana University');
      expect(lookup('player@umich.edu')).toBe('University of Michigan');
    }
  });

  it('prefers a specific campus domain over the university system', () => {
    expect(knownUniversityFromEmail('player@mail.hilo.hawaii.edu')).toBe(
      'University of Hawaii at Hilo',
    );
    expect(knownUniversityFromEmail('player@hawaii.edu')).toBe(
      'University of Hawaii System',
    );
  });

  it('keeps an unlisted domain private and matches whole domain labels', () => {
    for (const domain of ['NOTpurdue.edu', 'purdue.edu.unknown-example.edu']) {
      const email = `player@${domain}`;
      expect(knownUniversityFromEmail(email)).toBeNull();
      expect(privateUniversityFromEmail(email)).toBe(domain.toLowerCase());
    }
  });

  it('omits the university for missing, non-academic or malformed addresses', () => {
    for (const email of [
      null,
      undefined,
      '',
      'mit.edu',
      '@mit.edu',
      'a@@mit.edu',
      'a@edu',
      'a@-mit.edu',
      'a@mit..edu',
      'a@mit.edu.example.com',
      'a@example.com',
    ]) {
      expect(knownUniversityFromEmail(email)).toBeNull();
      expect(privateUniversityFromEmail(email)).toBeNull();
    }
  });
});
