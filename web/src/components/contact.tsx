/** How to reach the people who run the site, once CONTACT_EMAIL is set. */
export function Contact({ about }: { about: string }) {
  const address = process.env.CONTACT_EMAIL;
  return address ? <p>{about} Write to <a href={`mailto:${address}`}>{address}</a>.</p> : null;
}
