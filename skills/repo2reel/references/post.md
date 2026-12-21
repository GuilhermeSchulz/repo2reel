# Writing the post

Input: `reel/post-brief.md` (facts from the CLI) plus anything the user told you. Output: `reel/post.<lang>.md`.

## Shape (LinkedIn)

1. **Hook, 1 to 2 lines.** LinkedIn shows about 210 characters before "see more". Say the problem or the result, not "I'm excited to share". Good: "Planning a sprint shouldn't take a meeting. So I built a board where it takes one line."
2. **What it is, 1 sentence.** Name and what it does, in plain words.
3. **What the video shows, 3 to 5 short lines.** One line per scene/caption, in the same order as the video, so the text and the video tell one story.
4. **One honest detail.** How it's built (stack from the brief), a decision, something learned, or what was hard. One or two sentences.
5. **A question or a clear ask.** "What would you add?", "Looking for feedback on the onboarding." Not "thoughts?".
6. **Link in the first comment.** Write the comment text separately (repository URL + one line). Links in the body reduce reach.
7. **3 to 5 hashtags**, specific ones first (#vuejs, #laravel, #opensource, #buildinpublic, #webdev).

Length: 600 to 1,300 characters. Short paragraphs, blank lines between them. At most 2 emojis, or none.

## Rules

- Only claim what the video shows or the README says. No invented users, stars, metrics, "blazing fast" or "production ready".
- First person, the user's voice. If the user's other posts are available, match their tone.
- No AI tells: "In today's fast-paced world", "game-changer", "delve", "unlock", "I'm thrilled to announce", rows of rocket emojis.
- Name the stack in normal words ("built with Nuxt and Laravel"), not as a keyword list.
- If the project is a work or client project, ask before naming the company or showing internal data.

## Output file

```markdown
<post text>

---
First comment:
<repository URL> - <one line on what to look at first>

Attach: reel/reel-4x5.mp4
```

## Other platforms

- **X / Bluesky:** 1 to 3 short sentences, link in the post is fine, attach `reel-16x9.mp4` or `reel-1x1.mp4`.
- **Instagram Reels / YouTube Shorts / TikTok:** caption of 1 to 2 lines + hashtags, attach `reel-9x16.mp4`.
- **README:** put `reel/reel.gif` at the top: `![demo](reel/reel.gif)`.

## Portuguese (pt-BR)

Same shape. Write natural Brazilian Portuguese, not a translation: "Fiz um quadro de tarefas onde planejar a sprint leva uma linha." Hashtags can stay in English for reach, plus one or two in Portuguese (#programação, #desenvolvimentoweb).

## Example (from the bundled Taskboard demo)

> Planning a sprint shouldn't need a meeting.
> So I built Taskboard, a tiny kanban board where adding a task takes one line.
>
> In the video:
> → Add a task and tag it
> → Move it forward with one click
> → Filter the board by tag
> → See how the sprint is going
>
> It's plain HTML, CSS and JavaScript, no framework, because I wanted it to load instantly.
>
> What's the one feature your team's board is missing?
>
> #javascript #webdev #buildinpublic
