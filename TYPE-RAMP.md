# Type ramp — canonical, read straight out of Figma

Emitted from `getLocalTextStylesAsync()` on file `wPNvQdnmloIjURczoFkr4r`, 79 styles.
This is not a measurement of frames. These are the text styles themselves.

**Re-transcribe the ramp from this table. Do not add more one-off steps.**

The current ramp in code was built by measuring frames and naming by role
(`page-title`, `body-large`, `card-title`, `caption`, `ui-label`). Figma names by
scale. The two disagree, and every disagreement so far has resolved in Figma's
favour:

| Code said | Figma says | Verdict |
|---|---|---|
| `page-title` 32/40 | `Cal Sans/3XL` 32/36 | Figma |
| `body-large` 16/24 | `Onest/Regular/SM` 16/26 | Figma — 16/26 IS a step |
| "28/32 has no near neighbour" | `Cal Sans/2XL` 28/32 | Figma |
| "no 18px Cal Sans" | `Cal Sans/MD` 18/22 | Figma |
| "the ramp has never carried /26" | six `/26` steps below | Figma |

So `cal-2xl` should not exist as a bolt-on beside `page-title`. Name the steps the
way the file names them, and the drift stops permanently.

## Naming in code

Suggested, but the shape matters more than the spelling:

- `text-cal-3xl` … `text-cal-xs-2` for the Cal Sans column
- `text-onest-{weight}-{step}` for the rest, or keep weight as a separate axis

Role aliases may survive on top of these if they earn their keep — but an alias
must point at a step in this table, never carry its own numbers.

## Leading is not derivable

Do not compute it. Cal Sans runs size + 4 until 20 and then drifts; Onest varies by
weight at the same size — `Onest/Regular/SM` is 16/26, `Onest/Medium/SM` is 16/24,
`Onest/Light/XS-2` is 10/15 while `Onest/Medium/XS-2` is 10/14. Take every value
from the table.

## Gaps that are real

`Cal Sans` has no 56 (6XL). `Onest Light` is the only weight that does. Neither
family has 36 or 44. If a design needs one, that is a question, not a new step.

---

| Style | Family | Size | Leading |
|---|---|---|---|
| `Cal Sans/8XL` | Cal Sans Regular | 72 | 76 |
| `Cal Sans/7XL` | Cal Sans Regular | 64 | 68 |
| `Cal Sans/5XL` | Cal Sans Regular | 48 | 52 |
| `Cal Sans/4XL` | Cal Sans Regular | 40 | 44 |
| `Cal Sans/3XL` | Cal Sans Regular | 32 | 36 |
| `Cal Sans/2XL` | Cal Sans Regular | 28 | 32 |
| `Cal Sans/XL` | Cal Sans Regular | 24 | 28 |
| `Cal Sans/LG` | Cal Sans Regular | 20 | 24 |
| `Cal Sans/MD` | Cal Sans Regular | 18 | 22 |
| `Cal Sans/SM` | Cal Sans Regular | 16 | 20 |
| `Cal Sans/XS` | Cal Sans Regular | 14 | 18 |
| `Cal Sans/XS-1` | Cal Sans Regular | 12 | 16 |
| `Cal Sans/XS-2` | Cal Sans Regular | 10 | 14 |
| `Onest/Bold/8XL` | Onest Bold | 72 | 78 |
| `Onest/Bold/7XL` | Onest Bold | 64 | 70 |
| `Onest/Bold/5XL` | Onest Bold | 48 | 54 |
| `Onest/Bold/4XL` | Onest Bold | 40 | 46 |
| `Onest/Bold/3XL` | Onest Bold | 32 | 38 |
| `Onest/Bold/2XL` | Onest Bold | 28 | 34 |
| `Onest/Bold/XL` | Onest Bold | 24 | 32 |
| `Onest/Bold/LG` | Onest Bold | 20 | 28 |
| `Onest/Bold/MD` | Onest Bold | 18 | 26 |
| `Onest/Bold/SM` | Onest Bold | 16 | 24 |
| `Onest/Bold/XS` | Onest Bold | 14 | 20 |
| `Onest/Bold/XS-1` | Onest Bold | 12 | 16 |
| `Onest/Bold/XS-2` | Onest Bold | 10 | 14 |
| `Onest/Semi Bold/8XL` | Onest SemiBold | 72 | 78 |
| `Onest/Semi Bold/7XL` | Onest SemiBold | 64 | 70 |
| `Onest/Semi Bold/5XL` | Onest SemiBold | 48 | 54 |
| `Onest/Semi Bold/4XL` | Onest SemiBold | 40 | 46 |
| `Onest/Semi Bold/3XL` | Onest SemiBold | 32 | 38 |
| `Onest/Semi Bold/2XL` | Onest SemiBold | 28 | 34 |
| `Onest/Semi Bold/XL` | Onest SemiBold | 24 | 32 |
| `Onest/Semi Bold/LG` | Onest SemiBold | 20 | 28 |
| `Onest/Semi Bold/MD` | Onest SemiBold | 18 | 26 |
| `Onest/Semi Bold/SM` | Onest SemiBold | 16 | 24 |
| `Onest/Semi Bold/XS` | Onest SemiBold | 14 | 20 |
| `Onest/Semi Bold/XS-1` | Onest SemiBold | 12 | 16 |
| `Onest/Semi Bold/XS-2` | Onest SemiBold | 10 | 14 |
| `Onest/Medium/8XL` | Onest Medium | 72 | 78 |
| `Onest/Medium/7XL` | Onest Medium | 64 | 70 |
| `Onest/Medium/5XL` | Onest Medium | 48 | 54 |
| `Onest/Medium/4XL` | Onest Medium | 40 | 46 |
| `Onest/Medium/3XL` | Onest Medium | 32 | 38 |
| `Onest/Medium/2XL` | Onest Medium | 28 | 34 |
| `Onest/Medium/XL` | Onest Medium | 24 | 32 |
| `Onest/Medium/LG` | Onest Medium | 20 | 28 |
| `Onest/Medium/MD` | Onest Medium | 18 | 26 |
| `Onest/Medium/SM` | Onest Medium | 16 | 24 |
| `Onest/Medium/XS` | Onest Medium | 14 | 20 |
| `Onest/Medium/XS-1` | Onest Medium | 12 | 16 |
| `Onest/Medium/XS-2` | Onest Medium | 10 | 14 |
| `Onest/Regular/8XL` | Onest Regular | 72 | 78 |
| `Onest/Regular/7XL` | Onest Regular | 64 | 70 |
| `Onest/Regular/5XL` | Onest Regular | 48 | 54 |
| `Onest/Regular/4XL` | Onest Regular | 40 | 46 |
| `Onest/Regular/3XL` | Onest Regular | 32 | 38 |
| `Onest/Regular/2XL` | Onest Regular | 28 | 34 |
| `Onest/Regular/XL` | Onest Regular | 24 | 32 |
| `Onest/Regular/LG` | Onest Regular | 20 | 30 |
| `Onest/Regular/MD` | Onest Regular | 18 | 28 |
| `Onest/Regular/SM` | Onest Regular | 16 | 26 |
| `Onest/Regular/XS` | Onest Regular | 14 | 20 |
| `Onest/Regular/XS-1` | Onest Regular | 12 | 16 |
| `Onest/Regular/XS-2` | Onest Regular | 10 | 15 |
| `Onest/Light/8XL` | Onest Light | 72 | 78 |
| `Onest/Light/7XL` | Onest Light | 64 | 70 |
| `Onest/Light/6XL` | Onest Light | 56 | 62 |
| `Onest/Light/5XL` | Onest Light | 48 | 54 |
| `Onest/Light/4XL` | Onest Light | 40 | 46 |
| `Onest/Light/3XL` | Onest Light | 32 | 38 |
| `Onest/Light/2XL` | Onest Light | 28 | 34 |
| `Onest/Light/XL` | Onest Light | 24 | 32 |
| `Onest/Light/LG` | Onest Light | 20 | 30 |
| `Onest/Light/MD` | Onest Light | 18 | 28 |
| `Onest/Light/SM` | Onest Light | 16 | 26 |
| `Onest/Light/XS` | Onest Light | 14 | 20 |
| `Onest/Light/XS-1` | Onest Light | 12 | 16 |
| `Onest/Light/XS-2` | Onest Light | 10 | 15 |

---

## The mobile frames are now clean

Every text node on the 📱 Mobile page has been snapped onto a pair in this table —
141 nodes across two passes, zero unresolved. Including the fractional sizes
(32.18, 24.13, 16.09, 18.10) left by scaling the document page. If you read a size
off those frames now, it is a real step.

## One copy change

The picker line was "PDF, DOCX or TXT, up to 50MB." — the frame was ahead of the
code, which accepts `application/pdf`. Changed in Figma to **"PDF, up to 50MB."**
DOCX and TXT are a later capability, not a broken promise on the screen today.
