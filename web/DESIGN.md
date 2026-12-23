---
name: SkillStudio
description: A free article site for tech workers, drawn as a black and white code editor whose files are articles.
colors:
  white: "#ffffff"
  white-pressed: "#cfcfcf"
  black: "#000000"
  panel: "#0b0b0b"
  raised: "#1a1a1a"
  line: "#2c2c2c"
  edge: "#767676"
  muted: "#a6a6a6"
  text: "#e8e8e8"
typography:
  display:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "clamp(2.6rem, 10vw, 6rem)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "clamp(1.75rem, 3.4vw, 2.5rem)"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.035em"
  title:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.25
    letterSpacing: "-0.03em"
  article:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "clamp(1.9rem, 4.4vw, 3rem)"
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: "-0.04em"
  subtitle:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  lead:
    fontFamily: "IBM Plex Mono, JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "IBM Plex Mono, JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  reading:
    fontFamily: "IBM Plex Mono, JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.9375rem"
    fontWeight: 700
    lineHeight: 1.6
  small:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  none: "0px"
  round: "50%"
spacing:
  page-inline: "clamp(1rem, 3.2vw, 3rem)"
  gutter: "5.25rem"
  header-height: "3.5rem"
  tabs-height: "2.75rem"
  status-height: "2.25rem"
  sidebar-width: "17rem"
  control-height: "2.75rem"
components:
  button-primary:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0.5rem 1.15rem"
    height: "2.75rem"
  button-primary-hover:
    backgroundColor: "{colors.white-pressed}"
    textColor: "{colors.black}"
  button-secondary:
    backgroundColor: "{colors.black}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0.5rem 1.15rem"
    height: "2.75rem"
  button-secondary-hover:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.white}"
  button-danger:
    backgroundColor: "{colors.black}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "0.5rem 1.15rem"
    height: "2.75rem"
  button-danger-hover:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.white}"
    rounded: "{rounded.none}"
    padding: "0.55rem 0.8rem"
    height: "2.75rem"
  tree-item:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted}"
    padding: "0.25rem 1.25rem"
    height: "2rem"
  tree-item-current:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
  status-bar-live:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    height: "2.25rem"
  status-bar:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    height: "2.25rem"
---

# Design System: SkillStudio

## Overview

**Creative North Star: "The Code Editor"**

SkillStudio is a code editor whose files are articles. You browse a file tree, open an article as a tab, and read its real contents as source. The frame stays still and one document scrolls inside it.

The look is two code typefaces in black, white and grey. With no color to lean on, state is carried by white fill, weight, borders, icons and words. The site is dark only.

The audience is everyone who works in tech, not only programmers. The main message is "Deep dives, one section at a time." There are no coding exercises, so the editor look must never turn into a claim that people run code here.

All styles live in `src/app/globals.css`, with the tokens at the top. Components are in `src/components`.

**Key Characteristics:**
- JetBrains Mono for headings, code and controls. IBM Plex Mono for text to read.
- True black ground, neutral greys, no hue.
- Square corners and one-pixel rules, with no drop shadows.
- Fixed editor frame: header, file tree, tabs, status bar.
- White fill marks what matters now.
- Pictures are maps drawn from the real contents of an article.

## Colors

The palette is pure neutral: every value has equal red, green and blue.

### Primary
- **White** (`--white`): the only accent. Fills the current item, the primary button and read sections. Also used for headings, links, focus outlines and values that need emphasis.
- **Pressed White** (written directly as `#cfcfcf`): hover on a white button.

### Neutral
- **Black** (`--bg`): the page, and text on any white surface.
- **Panel** (`--panel`): the file tree, tab strip, inputs, notices and code blocks.
- **Raised** (`--raised`): row and control hover, table headings, inline code.
- **Line** (`--line`): decorative rules between regions and rows. It is too faint (1.5:1 on black) to be a control's only border.
- **Edge** (`--edge`): borders of controls, and line numbers. It is 4.6:1 on black but 4.3:1 on Panel, so use it for borders, not for text people must read.
- **Muted** (`--muted`): secondary text, 8.6:1 on black. The lowest grey for ordinary text.
- **Text** (`--text`): body text.

A few parts use their own greys in the stylesheet: map lines and code highlighting. Reuse the tokens before adding another.

### Named Rules
**The No Hue Rule.** Every color on the site is black, white or a neutral grey. Errors, warnings and success have no color of their own.

**The White Fill Rule.** White fill means active, chosen, primary or done. The status bar is white too, as part of the frame, except while someone reads or writes: then it goes dark so it doesn’t compete with the text.

**The Say It Twice Rule.** Never let fill or brightness carry meaning alone. Pair it with a word, icon, weight, border style or ARIA state. In a review, added lines have a `+` and a white edge as well as a lighter ground, and removed lines have a `-` and a strike.

## Typography

**Heading, Code and Control Font:** JetBrains Mono (with ui-monospace, Menlo, Consolas, monospace)
**Reading Font:** IBM Plex Mono (with JetBrains Mono behind it)

**Character:** JetBrains Mono is the editor, and IBM Plex Mono is the writing in it. Every letter in both is 0.6em wide, so lines keep their length and nothing moves when a font arrives. Size, weight and brightness make the hierarchy. Large headings are extra bold and tightly spaced, and body text is regular.

The fonts are self-hosted in `src/fonts` under the SIL Open Font License. JetBrains Mono’s Latin file is preloaded. IBM Plex Mono (regular, bold and italic) loads when text needs it. JetBrains Mono’s italic and extended Latin load only when a page uses them. The two TTF files serve share images.

### Hierarchy
- **Display** (800, up to 6rem, 1.02): the home headline only.
- **Headline** (800, up to 2.5rem, 1.25): page titles.
- **Article** (800, up to 3rem, 1.12 to 1.2): the title of an article or a section on its own page.
- **Title** (800, 1.5rem, 1.25): main sections on the home and article pages. Also `##` headings in an article.
- **Subtitle** (1.25rem): workspace sections, article rows, dialogs and `###` headings.
- **Lead** (400, 1.125rem, 1.6): summaries, the home introduction, search fields and the article source.
- **Body** (400, 0.9375rem, 1.6): the interface. Form fields use 1rem.
- **Reading** (400, 1rem, 1.75): article text, at most 68ch wide.
- **Label** (700, 0.9375rem): field labels, buttons and table headings, in sentence case.

- **Small** (400, 0.875rem): the status bar, shortcut hint, counts and text diagrams. Nothing is smaller.

Three sizes follow the text around them: inline code (.95em), the `article` keyword in a page title (.5em) and formulas (1.15em).

### Named Rules
**The Two Faces Rule.** If someone reads it as a sentence, it is IBM Plex Mono: paragraphs, summaries, article text, hints, table cells. If it names, operates or is code, it is JetBrains Mono: headings, buttons, labels, navigation, tabs, code, the writing box, diagrams and share images. Use `--words` and `--code`. Formulas are the one exception and use a math font, because brackets and roots stretch only there.

**The Plain Characters Rule.** Code shows the characters to type, so ligatures are off in code, the editor and error messages.

**The Highlight Without Color Rule.** Code is highlighted by weight, slant, brightness and underline. Keywords are bold white, strings are grey with a dotted underline, comments are italic.

## Layout

The body is a grid: header across the top, file tree on the left (17rem), tabs and one scrolling document on the right, status bar across the bottom. The header, tabs and status bar stick to the window. Pages are at most 90rem wide, and text blocks stop at 62ch to 72ch.

A document with line numbers has a 5.25rem left gutter. The home page adds an 11.5rem minimap on the right. Article pages add a 19rem panel, which scrolls by itself if it is taller than the window. A section page adds a 17rem list of its headings from 84em up.

Article text stops at 68 characters. A diagram may use the free width beside it, and scrolls sideways in its frame beyond that.

In a section, the article's outline replaces the file tree.

The section editor fills the window. The text and its preview scroll separately, and the preview follows the caret. The review page keeps the decision beside the article from 84em up.

**Breakpoints**
- **Up to 84em:** the home minimap goes.
- **Below 68em:** the tree and section outline become bottom sheets opened by buttons. Tabs go. The header and status bar scroll with the page, and side-by-side layouts stack. A section keeps a slim bar at the top with its place and the section list. The editor shows either the text or the preview.
- **Below 84em:** a section's headings fold into "On this page" above the text.
- **Below 48em:** staff tables become cards. Line numbers and their gutter go. Article rows keep a small map beside the text.
- **Up to 30em:** the search button moves under its field, and the "Go to" button shows only its icon.
- **Container up to 17rem:** article rows and the article source stack into one column. This catches large text on a small phone, which a viewport query misses.

### Named Rules
**The Shrinkable Column Rule.** Grid columns that hold text use `minmax(0, 1fr)`, not a bare `1fr`. Otherwise long words widen the page. Text at 200% must fit a 390px screen.

**The Line Counter Rule.** Line numbers reset on `.listing > :first-child`, never on `.listing`. The listing is a size container, which hides its own counters from its content, so resetting there breaks the numbering.

`.listing` and `.article-list` are the size containers for the 17rem query. New blocks that need it must sit inside one of them. On a `.line` with a different line height, set `--row` to that height so its number lines up.

## Elevation & Depth

The system is flat. Depth comes from three dark surfaces (Black, Panel, Raised) and one-pixel rules. There are no drop shadows, blurs or gradients, except the fade at the edge of a diagram that continues out of sight. The `box-shadow` on the active tab only draws its white top edge and hides the rule beneath it. Dialogs and sheets sit on a black backdrop at 80% opacity.

## Shapes

Corners are square. Radio buttons and the unsaved-changes dot are round.

Border style carries meaning:
- **Solid, 1px Line:** separates content.
- **Solid, 1px Edge:** something you can operate, or a contained notice.
- **Solid, 2px White:** needs attention, or an error.
- **Dashed, 1px:** empty, or destructive.

The block cursor after the SkillStudio name and the home headline is the one ornament.

## Components

### Buttons
- **Primary:** solid white with bold black text. Hover darkens to Pressed White.
- **Secondary:** black with an Edge border. Hover gives a white border and Raised fill.
- **Danger:** black with a dashed white border. Hover turns it solid white. Used for deleting, removing, deactivating and resetting.
- **States:** pressing moves a button down 1px. Disabled buttons fade to 55%. While working, the label reads "Please wait…".
- Deleting, publishing, removing and changing access ask first, in the site's own dialog (`ask` in `src/components/confirm.tsx`). Its button repeats the action, such as "Remove article". Only the browser's Back button still uses the browser's own box.

### Inputs / Fields
- **Style:** Panel fill, Edge border, 2.75rem minimum height, bold label above and Muted hint below. Hover turns the border white.
- **Select:** the arrow is `/select-arrow.svg`, because the security policy blocks `data:` images.
- **Choice without a safe default:** starts at "Choose a …" and must be answered.
- **Password:** has a Show button.
- **Field error:** bold, with an alert icon, under the field it is about. The field gets a 2px white border and the focus.
- **Other errors:** the message has a 2px white border, bold text and an alert icon. Success is a check icon and words.
- **Unsaved changes:** a white dot with "Unsaved changes" beside the form, and a dot before the title in the active tab. Section text and article details save by themselves. Review feedback is kept in the browser until it's sent, and the line says so.
- **Search:** a larger field (4rem tall, 2px border) joined to a white "Search" button.

### Navigation
- **File tree:** Muted links with a Raised hover. The current page is white with bold black text.
- **Tabs:** the last five articles opened. An article has one tab, which goes back to the section that was open. Other pages have a tab only while open, so private pages leave no trace.
- **Header links:** the current page is white, bold and has a 2px underline.
- **Search or go to:** a dialog opened with Ctrl K or Command K. It lists recent articles, pages and topics, then searches articles, sections and authors. The selected result is white.
- **Status bar:** two short facts, then the rules, terms, privacy and RSS links. Keep the facts true. While someone reads or writes it is dark and shows their place, time left, or whether the text is saved (`src/components/status.tsx`).

### Links and focus
- Links in content are white and underlined. The underline thickens on hover.
- Focus is a 2px white outline. On a white surface it must be black, and usually inset.

### Article map
An SVG drawn from the article's sections (`src/components/article-map.tsx`), aligned to the left. For each section, a bright line is the title, grey lines are its text by length, two short indented lines mean it has code, and a box means it has diagrams. With a reader's progress, read sections are solid white and the rest are outlined. It shows the first 12 sections. The article page explains the marks in one line.

Maps are hidden from screen readers, so state the same facts in text nearby.

### Article row
A map, the title and summary, then topic, author and length, separated by rules. The whole row is the link target: the title link stretches over it, and focus outlines the full row. In the library, a row also has a button, which sits above the stretched link.

### Finished article
A block with a 2px white border says "You finished this article", followed by up to three articles to read next.

### Diagrams
A diagram is drawn at its own size and scrolls sideways when it is too wide, with a fade at the edge. "Open full size" fits it to the window and zooms. Corners are square, and messages have a black edge so lines don't cross the words. After changing how diagrams look, raise `look` in `src/content/diagrams.ts`.

### Article source
The article's real facts written like a declaration: `article Name {`, then name and value lines. Values come from the database, and rows without a value are left out. The keyword and braces are hidden from screen readers.

### Changes
A reviewer sees a returned article as a text comparison by section. Unchanged text is Muted, added lines are bold on a lighter ground, and removed lines are struck through.

### Disclosures
Use `<details>` with the drawn Lucide `ChevronRight` first in the summary. It turns 90 degrees when open. The browser's own marker is hidden.

### Article text
Headings keep their Markdown marks (`##`, `###`) in Muted, and lists use hyphens. Code blocks have a bar with the language, a Copy button, and a Wrap button when a line is too long. Tables scroll sideways inside their own frame, which takes keyboard focus.

### Motion
The home page prints the article source line by line, and the headline cursor blinks four times, then rests. Loading placeholders pulse while the page loads. Chevrons and checkboxes have a transition under 0.2s. All of this is off under reduced motion.

### Security policy limits
The production policy blocks inline `style` attributes and `data:` images. Development doesn't send the policy, so a mistake shows only in a production build. Put styles in `globals.css`. For a variable size, use SVG attributes or a `<progress>` element. Share images and the Apple icon may use `style`, because they are rendered to PNG on the server.

## Do's and Don'ts

### Do:
- **Do** use the tokens in `globals.css` for color, frame sizes and page padding.
- **Do** use white fill only for active, chosen, primary or done, and pair every state with a word, icon, weight or border.
- **Do** draw maps and facts from real contents and the person's real progress.
- **Do** keep controls at least 44px tall on phones and touch screens.
- **Do** switch the focus outline to black on white surfaces.
- **Do** check new pages at 390px with 200% text, with reduced motion, and in forced colors, where fills that carry meaning need a border or system color.

### Don't:
- **Don't** add a hue, a light theme or a third typeface.
- **Don't** say or suggest that readers can run code or do exercises here.
- **Don't** use inline `style` attributes or `data:` images on pages.
- **Don't** round corners or add drop shadows, blurs or gradients.
- **Don't** show the browser's own disclosure marker.
- **Don't** use stock pictures or cover art. The map is the picture.
- **Don't** add an entrance animation to ordinary pages. Motion belongs to the home page.
