/** Valid identifiers shared by the editor and its pre-publication checks. */
export function isValidProjectSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/** The editor derives the slug by lowercasing the owner supplied project code. */
export function isValidNewProjectCode(value: string): boolean {
  return value.length >= 2 && value.length <= 36 &&
    /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*$/.test(value);
}
