import universities from './university-domains.json';

const campusEmail =
  /^[a-z0-9._%+-]+@((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+edu)$/i;
const universitiesByDomain: Readonly<Record<string, string>> = universities;

function campusDomain(email?: string | null): string | null {
  return typeof email === 'string'
    ? (campusEmail.exec(email.trim())?.[1].toLowerCase() ?? null)
    : null;
}

function universityForDomain(domain: string | null): string | null {
  if (!domain) return null;
  let candidate = domain;
  while (candidate !== 'edu') {
    if (Object.hasOwn(universitiesByDomain, candidate)) {
      return universitiesByDomain[candidate];
    }
    candidate = candidate.slice(candidate.indexOf('.') + 1);
  }
  return null;
}

export function knownUniversityFromEmail(email?: string | null): string | null {
  return universityForDomain(campusDomain(email));
}

export function privateUniversityFromEmail(
  email?: string | null,
): string | null {
  const domain = campusDomain(email);
  return universityForDomain(domain) ?? domain;
}
