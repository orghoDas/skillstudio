export type Email = { to: string; subject: string; text: string; html: string };

const escape = (value: string) => value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

// Messages never include the account's name. Anyone can sign up with someone
// else's address, and the name would let them write part of the email.
function message(to: string, subject: string, intro: string, action: string, url: string, outro: string): Email {
  return {
    to,
    subject,
    text: `${intro}\n\n${action}: ${url}\n\n${outro}\n\nSkillStudio`,
    html: `<!doctype html><html lang="en"><body style="font-family:'JetBrains Mono',Menlo,Consolas,monospace;line-height:1.6;color:#111">
<p>${escape(intro)}</p>
<p><a href="${escape(url)}" style="display:inline-block;padding:12px 18px;border:1px solid #fff;background:#000;color:#fff;font-weight:bold;text-decoration:none">${escape(action)}</a></p>
<p>${escape(outro)}</p><p>SkillStudio</p></body></html>`,
  };
}

export const verifyAddressEmail = (to: string, url: string) => message(
  to, "Verify your SkillStudio email", "Confirm this address to finish creating your SkillStudio account.", "Verify email", url,
  "The link works for one hour. If you didn’t create an account, don’t open it and ignore this email.",
);

export const resetPasswordEmail = (to: string, url: string) => message(
  to, "Reset your SkillStudio password", "Someone asked to reset the password for this address.", "Choose a new password", url,
  "The link works once, for one hour. If this wasn’t you, ignore this email and your password stays the same.",
);

export const existingAccountEmail = (to: string, url: string) => message(
  to, "You already have a SkillStudio account", "Someone tried to sign up with this address, but it already has an account.",
  "Reset your password", url, "If you remember your password, sign in as usual. If this wasn’t you, ignore this email.",
);
