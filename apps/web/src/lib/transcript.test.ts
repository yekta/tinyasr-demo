import { expect, test } from "bun:test"

import { applyEvents, biasText, emptyTranscript, restoreCase, toSrt, toText } from "./transcript"

const word = (text: string, start: number, end: number, join?: boolean) => ({ text, start, end, join })

test("committed words replace the open ones, and a final pass replaces everything", () => {
  const live = applyEvents(emptyTranscript, [
    { type: "partial", open: [word("Helo", 0, 0.4)], tail: [word("wor", 0.5, 0.8)] },
    { type: "commit", words: [word("Hello", 0, 0.4), word("world.", 0.5, 0.9)] },
  ])
  expect(live).toEqual({ words: [word("Hello", 0, 0.4), word("world.", 0.5, 0.9)], open: [], tail: [] })
  expect(applyEvents(live, [{ type: "replace", words: [word("Hi.", 0, 0.4)] }]).words).toEqual([word("Hi.", 0, 0.4)])
})

test("text keeps paragraphs and joins syllables without a space", () => {
  const words = [word("One.", 0, 1), word("\n\n", 1, 1, true), word("ខ្មែរ", 1, 2), word("ភាសា", 2, 3, true)]
  expect(toText(words)).toBe("One.\n\nខ្មែរភាសា")
})

test("subtitles break after sentences and pauses", () => {
  const words = [word("Hi", 0, 0.5), word("there.", 0.5, 1), word("So", 1.1, 1.4), word("yes", 3661.5, 3662)]
  expect(toSrt(words)).toBe(
    "1\n00:00:00,000 --> 00:00:01,000\nHi there.\n\n" +
      "2\n00:00:01,100 --> 00:00:01,400\nSo\n\n" +
      "3\n01:01:01,500 --> 01:01:02,000\nyes\n",
  )
})

test("custom words are kept apart whatever separates them", () => {
  expect(biasText(" Donjon,Pavel Durov ,, Unbind\nMotile")).toBe("Donjon , Pavel Durov , Unbind , Motile")
  expect(biasText(" , ")).toBe("")
})

test("custom words get their capitals back, phrases only as a whole", () => {
  const heard = ["the", "motile,", "app", "will", "ask", "will", "smith."].map((text, at) => word(text, at, at + 1))
  const spelled = restoreCase(heard, "Motile, Will Smith, app").map(({ text }) => text)
  expect(spelled).toEqual(["the", "Motile,", "app", "will", "ask", "Will", "Smith."])
})
