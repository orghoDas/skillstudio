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
  body:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  reading:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "JetBrains Mono, ui-monospace, Menlo, Consolas, monospace"
    fontSize: "0.9375rem"
    fontWeight: 700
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
  status-bar:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    height: "2.25rem"
  result-passed:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    padding: "clamp(1.5rem, 4vw, 3rem)"
  certificate:
    backgroundColor: "{colors.white}"
    textColor: "{colors.black}"
    padding: "1.75rem"
---

# Design System: SkillStudio

## Overview

**Creative North Star: "The Code Editor"**

SkillStudio is a code editor whose files are articles. You browse a file tree, open an article as a tab, and read its real contents as source. The frame stays still and one document scrolls inside it.

The look is one code typeface in black, white and grey. With no color to lean on, state is carried by white fill, weight, borders, icons and words. The site is dark only.

The audience is everyone who works in tech, not only programmers. The main message is "Deep dives, one section at a time." There are no coding exercises, so the editor look must never turn into a claim that people run code here.

The older course pages use the same parts until they are removed. Where this file says course, the article version follows the same rule unless it has its own entry.

All styles live in `src/app/globals.css`, with the tokens at the top. Components are in `src/components`.

**Key Characteristics:**
- One typeface, JetBrains Mono, at every size.
- True black ground, neutral greys, no hue.
- Square corners and one-pixel rules, with no drop shadows.
- Fixed editor frame: header, file tree, tabs, status bar.
- White fill marks what matters now.
- Pictures are maps drawn from the real contents of an article or course.

## Colors

The palette is pure neutral: every value has equal red, green and blue.

### Primary
- **White** (`--white`): the only accent. Fills the current item, the chosen answer, the primary button, finished work and certificates. Also used for headings, links, focus outlines and values that need emphasis.
- **Pressed White** (written directly as `#cfcfcf`): hover on a white button.

### Neutral
- **Black** (`--bg`): the page, and text on any white surface.
- **Panel** (`--panel`): the file tree, tab strip, inputs, notices and code blocks.
- **Raised** (`--raised`): row and control hover, table headings, inline code.
- **Line** (`--line`): decorative rules between regions and rows. It is too faint (1.5:1 on black) to be a control's only border.
- **Edge** (`--edge`): borders of controls, and line numbers. It is 4.6:1 on black but 4.3:1 on Panel, so use it for borders, not for text people must read.
- **Muted** (`--muted`): secondary text, 8.6:1 on black. The lowest grey for ordinary text.
- **Text** (`--text`): body text.

A few parts use their own greys in the stylesheet: map lines, locked lessons and code highlighting. Reuse the tokens before adding another.

### Named Rules
**The No Hue Rule.** Every color on the site is black, white or a neutral grey. Errors, warnings and success have no color of their own.

**The White Fill Rule.** White fill means active, chosen, primary or done. The status bar is the one permanent white surface, and it is part of the frame. An exam timer also turns white in its last minute.

**The Say It Twice Rule.** Never let fill or brightness carry meaning alone. Pair it with a word, icon, weight, border style or ARIA state. "Your answer, correct" is written out beside its check icon.

## Typography

**Display, Body and Label Font:** JetBrains Mono (with ui-monospace, Menlo, Consolas, monospace)

**Character:** The same face does every job. Size, weight and brightness make the hierarchy. Large headings are extra bold and tightly spaced, and body text is regular.

The fonts are self-hosted in `src/fonts` under the SIL Open Font License. The Latin file loads on every page. Italic and extended Latin load only when a page uses them. The two TTF files serve share images and certificate PDFs.

### Hierarchy
- **Display** (800, up to 6rem, 1.02): the home headline only.
- **Headline** (800, up to 2.5rem, 1.25): page titles. A course written as source goes to 3.25rem, a lesson title to 3rem, and a pass or finish message to 4rem.
- **Title** (800, 1.5rem, 1.25): main sections on the home and course pages. Workspace sections use 1.25rem.
- **Body** (400, 0.9375rem, 1.6): the interface. Form fields use 1rem.
- **Reading** (400, 1rem, 1.75): lesson text, at most 68ch wide.
- **Label** (700, 0.9375rem): field labels, buttons and table headings, in sentence case.

The smallest text is 0.8125rem, used only for the shortcut hint and lesson status.

### Named Rules
**The One Face Rule.** Everything on the site is JetBrains Mono, including code samples, share images and certificates.

**The Highlight Without Color Rule.** Code is highlighted by weight, slant, brightness and underline. Keywords are bold white, strings are grey with a dotted underline, comments are italic.

## Layout

The body is a grid: header across the top, file tree on the left (17rem), tabs and one scrolling document on the right, status bar across the bottom. The header, tabs and status bar stick to the window. Pages are at most 90rem wide, and text blocks stop at 62ch to 72ch.

A document with line numbers has a 5.25rem left gutter. The home page adds an 11.5rem minimap on the right. Article and course pages add a 19rem panel, which scrolls by itself if it is taller than the window. A section page adds a 17rem list of its headings from 84em up.

Article text stops at 68 characters. A diagram may use the free width beside it, and scrolls sideways in its frame beyond that.

In a section or lesson, its outline replaces the file tree. During an exam, the tree and tabs both go, and a bar with progress, save state and time sticks below the header.

**Breakpoints**
- **Up to 84em:** the home minimap goes.
- **Below 68em:** the tree, lesson outline and catalog filters become bottom sheets opened by buttons. Tabs go. The header and status bar scroll with the page, and side-by-side layouts stack.
- **Below 48em:** line numbers and their gutter go. Course rows keep a small map beside the text.
- **Up to 30em:** the search button moves under its field, and the "Go to" button shows only its icon.
- **Container up to 17rem:** course rows and the course source stack into one column. This catches large text on a small phone, which a viewport query misses.

### Named Rules
**The Shrinkable Column Rule.** Grid columns that hold text use `minmax(0, 1fr)`, not a bare `1fr`. Otherwise long words widen the page. Text at 200% must fit a 390px screen.

**The Line Counter Rule.** Line numbers reset on `.listing > :first-child`, never on `.listing`. The listing is a size container, which hides its own counters from its content, so resetting there breaks the numbering.

`.listing` and `.course-list` are the size containers for the 17rem query. New blocks that need it must sit inside one of them. On a `.line` with a different line height, set `--row` to that height so its number lines up.

## Elevation & Depth

The system is flat. Depth comes from three dark surfaces (Black, Panel, Raised) and one-pixel rules. There are no drop shadows, blurs or gradients. The `box-shadow` on the active tab only draws its white top edge and hides the rule beneath it. Dialogs and sheets sit on a black backdrop at 80% opacity.

## Shapes

Corners are square. Radio buttons and the unsaved-changes dot are round.

Border style carries meaning:
- **Solid, 1px Line:** separates content.
- **Solid, 1px Edge:** something you can operate, or a contained notice.
- **Solid, 2px White:** needs attention, an error, or the correct answer.
- **Dashed, 1px:** empty, not yet issued, wrong, or destructive.

The block cursor after the SkillStudio name and the home headline is the one ornament.

## Components

### Buttons
- **Primary:** solid white with bold black text. Hover darkens to Pressed White.
- **Secondary:** black with an Edge border. Hover gives a white border and Raised fill.
- **Danger:** black with a dashed white border. Hover turns it solid white. Used for deleting, revoking, deactivating and resetting.
- **States:** pressing moves a button down 1px. Disabled buttons fade to 55%. While working, the label reads "Please wait…".
- Deleting, publishing, archiving and changing access ask for confirmation first.

### Inputs / Fields
- **Style:** Panel fill, Edge border, 2.75rem minimum height, bold label above and Muted hint below. Hover turns the border white.
- **Select:** the arrow is `/select-arrow.svg`, because the security policy blocks `data:` images.
- **Error:** the message has a 2px white border, bold text and an alert icon. Success is a check icon and words.
- **Unsaved changes:** a white dot with "Unsaved changes" beside the form, and a dot in the active tab.
- **Search:** a larger field (4rem tall, 2px border) joined to a white "Search" button.

### Navigation
- **File tree:** Muted links with a Raised hover. The current page is white with bold black text.
- **Tabs:** the last five articles, sections, courses and lessons opened. Other pages have a tab only while open, so private pages leave no trace.
- **Header links:** the current page is white, bold and has a 2px underline.
- **Go to:** a dialog opened with Ctrl K or Command K. The selected result is white.
- **Status bar:** two short facts and the RSS link. Keep the facts true.

### Links and focus
- Links in content are white and underlined. The underline thickens on hover.
- Focus is a 2px white outline. On a white surface it must be black, and usually inset.

### Article map
An SVG drawn from the article's sections (`src/components/article-map.tsx`), aligned to the left. For each section, a bright line is the title, grey lines are its text by length, two short indented lines mean it has code, and a box means it has diagrams. With a reader's progress, read sections are solid white and the rest are outlined. It shows the first 12 sections.

### Article row and source
These follow the course versions below. The source starts `article Name {`. In the library, a row also has a button, which sits above the stretched title link.

### Course row
A map, the course title and summary, then topic, level and length, separated by rules. The whole row is the link target: the title link stretches over it, and focus outlines the full row. Don't put another link or button inside.

### Course source
The course's real facts written like a declaration: `course Name {`, then name and value lines. Values come from the database, and rows without a value are left out. The keyword and braces are hidden from screen readers.

### Course map
An SVG drawn from the course's own modules and lessons (`src/components/course-map.tsx`). A short line is a module, longer lines are lessons by length, a small box is a quiz, and a full-width bar is the final exam. With a learner's progress, finished lessons are solid white and the rest are outlined. The exam bar is solid for a learner only once they pass. A quiz box fills when its lesson is finished, because passing the quiz finishes it.

Maps are hidden from screen readers, so state the same facts in text nearby.

### Disclosures
Use `<details>` with the drawn Lucide `ChevronRight` first in the summary. It turns 90 degrees when open. The browser's own marker is hidden.

### Lessons
Headings keep their Markdown marks (`##`, `###`) in Muted, and lists use hyphens. Code blocks have a bar with the language and a Copy button. Tables scroll sideways inside their own frame, which takes keyboard focus.

### Answers and results
- A chosen answer is filled white. In a review, the correct answer has a 2px white border and a wrong one is dashed. Both have an icon and words.
- Passing a quiz or exam, or finishing a course, gets a full white panel. "Not passed yet" stays black with a 2px Edge border.

### Certificates
A certificate is a white sheet with black text, on the site and in the PDF. A certificate that hasn't been issued, or was revoked, is a dashed black box.

### Motion
The home page prints the article source line by line, and the headline cursor blinks four times, then rests. White result panels and certificates unroll once (0.7s). Loading placeholders pulse while the page loads. Chevrons and checkboxes have a transition under 0.2s. All of this is off under reduced motion.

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
- **Don't** add a hue, a light theme or a second typeface.
- **Don't** say or suggest that lessons include coding exercises.
- **Don't** use inline `style` attributes or `data:` images on pages.
- **Don't** round corners or add drop shadows, blurs or gradients.
- **Don't** show the browser's own disclosure marker.
- **Don't** use stock pictures or cover art. The map is the picture.
- **Don't** add an entrance animation to ordinary pages. Motion belongs to the home page, results and certificates.
