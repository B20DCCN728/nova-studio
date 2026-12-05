# Không còn ai ở lại — project brief

An original example project used to demonstrate the workflow. The lyric, title and MIDI
guide in this folder were written for this repository and are free to use as a template.

| Field | Value |
|---|---|
| Genre | Melodic rap / sad pop-rap |
| Tempo | 94 BPM (half-time feel available at 188) |
| Key | F# minor (natural) |
| Progression | i – VI – III – VII → F#m9 – Dmaj9 – Amaj9 – E9, 1 bar each |
| Mood | Late night, empty city, letting go without blaming anyone |
| Structure | Intro 4 · Verse 1 16 · Hook 8 · Verse 2 16 · Hook 8 · Bridge 8 · Hook 8 · Outro 4 |

## Sound palette

- Keys: soft Rhodes or felt piano playing the 9th-chord voicings from `midi/`.
- Bass: 808 following chord roots, short glide into the VII chord.
- Drums: half-time trap kit, snare/clap on beat 3, sparse hats with occasional 1/32 rolls.
- Texture: vinyl noise and rain foley, low-passed in the intro and outro.

## Workflow checklist

1. Import `midi/khong-con-ai-o-lai_chords.mid` (Chords + Bass tracks) and `midi/khong-con-ai-o-lai_motif.mid` into your DAW at 94 BPM.
2. Replace the guide sounds, build drums, arrange by the structure above.
3. Paste `lyrics.md` into the dashboard **Lyrics** tab; check syllable balance and rhyme tails.
4. Record a guide vocal and run **Vocal pitch** on the dry stem for the hook.
5. Bounce a rough mix and run **Audio analysis** to sanity-check tempo, key and levels.

Regenerate the MIDI at any time with `cd backend && uv run python ../docs/examples/khong-con-ai-o-lai/make_midi.py`.
