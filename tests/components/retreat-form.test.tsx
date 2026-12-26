// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { FoundPerson, RetreatAnswers } from "@/components/public/find-me"

const { api, uploadPhoto } = vi.hoisted(() => ({ api: vi.fn(), uploadPhoto: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))
vi.mock("@/lib/upload-photo", () => ({ uploadPhoto }))

import { AnswersForm } from "@/components/public/retreat/answers-form"
import { ApiFailure } from "@/lib/api-client"

const EVENT = { id: "retreat-1", day: "2027-04-10" }
const BEA: FoundPerson = { id: "bea", firstName: "Bea", lastInitial: "S.", state: "none", attendedAt: null, arrival: null, core: false }
const ON_FILE: RetreatAnswers = { category: "youth", is_core: false, has_baby_photo: false, has_guardian: false }

/** Turns 18 the day after the retreat. */
const MINOR = ["11", "4", "2009"] as const
const YOUNG_ADULT = ["1", "1", "2000"] as const

const onSent = vi.fn()

function show(props: Partial<Parameters<typeof AnswersForm>[0]> = {}) {
  return render(<AnswersForm event={EVENT} person={BEA} onSent={onSent} {...props} />)
}
function typeBirthday([day, month, year]: readonly [string, string, string]) {
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: day } })
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: month } })
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: year } })
}
const consent = () => screen.getByRole("checkbox", { name: /privacy policy/ })
const send = (name = "Sign me up") => userEvent.click(screen.getByRole("button", { name }))
const pickPhoto = (container: HTMLElement) =>
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [new File(["x"], "baby.jpg", { type: "image/jpeg" })] },
  })
const sent = () => api.mock.calls[0][1].body

beforeEach(() => {
  api.mockReset().mockResolvedValue({ ok: true, memberId: "bea", firstName: "Bea", known: false, attendedAt: null })
  uploadPhoto.mockReset().mockResolvedValue("baby-1.jpg")
  onSent.mockReset()
  sessionStorage.clear()
  // jsdom has none of these.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  URL.createObjectURL = () => "blob:photo"
  URL.revokeObjectURL = () => undefined
})
afterEach(cleanup)

describe("retreat sign-up form", () => {
  it("won't take someone under 18 on the retreat's day without a guardian", async () => {
    show()
    typeBirthday(MINOR)
    for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box)
    await send()
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByLabelText("Their name")).toHaveFocus()

    await userEvent.type(screen.getByLabelText("Their name"), "Mrs. Santiago")
    await userEvent.type(screen.getByLabelText("Their cellphone number"), "0918 555 0200")
    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent().retreat).toMatchObject({ category: "youth", guardian_name: "Mrs. Santiago", guardian_contact: "0918 555 0200" })
  })

  it("asks an under-18 to confirm their guardian knows", async () => {
    show()
    typeBirthday(MINOR)
    await userEvent.type(screen.getByLabelText("Their name"), "Mrs. Santiago")
    await userEvent.type(screen.getByLabelText("Their cellphone number"), "0918 555 0200")
    await userEvent.click(consent())
    await send()
    expect(api).not.toHaveBeenCalled()
  })

  it("doesn't ask again for a guardian who is on file, but won't mix two people's details", async () => {
    show({ onFile: { ...ON_FILE, has_guardian: true } })
    typeBirthday(MINOR)
    await userEvent.type(screen.getByLabelText(/Their name/), "Lola Nene")
    await send("Save")
    expect(api).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText(/Their name/))
    await send("Save")
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(api.mock.calls[0][1].method).toBe("PATCH")
    expect(sent().retreat).not.toHaveProperty("guardian_name")
  })

  it("needs a photo from YA, unless one is on file", async () => {
    const first = show()
    typeBirthday(YOUNG_ADULT)
    await userEvent.click(consent())
    await send()
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByText(/need to add a photo/)).toBeInTheDocument()
    first.unmount()

    show({ onFile: { ...ON_FILE, category: "ya", has_baby_photo: true } })
    typeBirthday(YOUNG_ADULT)
    await send("Save")
    await waitFor(() => expect(onSent).toHaveBeenCalled())
  })

  it("lets Core sign up without a photo", async () => {
    show({ person: { ...BEA, core: true } })
    typeBirthday(YOUNG_ADULT)
    expect(screen.getByRole("radio", { name: /Core/ })).toBeChecked()
    await userEvent.click(consent())
    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent().retreat).toMatchObject({ category: "ya", is_core: true })
  })

  it("picks the category from the birthday, but never over their own choice", async () => {
    show()
    typeBirthday(YOUNG_ADULT)
    expect(screen.getByRole("radio", { name: /YA/ })).toBeChecked()
    typeBirthday(MINOR)
    expect(screen.getByRole("radio", { name: /Youth/ })).toBeChecked()

    await userEvent.click(screen.getByRole("radio", { name: /Core/ }))
    typeBirthday(YOUNG_ADULT)
    expect(screen.getByRole("radio", { name: /Core/ })).toBeChecked()
  })

  it("only sends consent that was ticked", async () => {
    show({ person: { ...BEA, core: true } })
    typeBirthday(YOUNG_ADULT)
    await send()
    expect(api).not.toHaveBeenCalled()

    await userEvent.click(consent())
    await send()
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    expect(sent().privacyConsent).toBe(true)
    cleanup()

    // A correction asks for no consent, so it claims none.
    api.mockClear()
    show({ onFile: ON_FILE })
    typeBirthday(["1", "1", "2007"])
    await send("Save")
    await waitFor(() => expect(api).toHaveBeenCalledTimes(1))
    expect(sent()).not.toHaveProperty("privacyConsent")
  })

  it("keeps every answer when the photo can't be sent, and lets them try again", async () => {
    uploadPhoto.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    const { container } = show({ person: null, typed: { email: "bea@example.com", mobile: "" } })
    await userEvent.type(screen.getByLabelText("First name"), "Bea")
    await userEvent.type(screen.getByLabelText("Last name"), "Santiago")
    await userEvent.type(screen.getByLabelText("Cellphone number"), "0917 555 0101")
    typeBirthday(YOUNG_ADULT)
    pickPhoto(container)
    await userEvent.click(consent())
    await send()

    expect(await screen.findByText(/The photo wasn't sent.*No signal/)).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByLabelText("First name")).toHaveValue("Bea")
    expect(screen.getByLabelText(/^Email/)).toHaveValue("bea@example.com")
    expect(consent()).toBeChecked()
    expect(screen.getByAltText("The photo you picked")).toBeInTheDocument()

    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent().retreat.baby_photo_url).toBe("baby-1.jpg")
    expect(sessionStorage).toHaveLength(0)
  })

  it("doesn't ask an under-12 for anything more", () => {
    show()
    typeBirthday(["1", "1", "2018"])
    expect(screen.getByText(/for ages 12 and up/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Sign me up" })).not.toBeInTheDocument()
  })

  it("doesn't hold up a walk-in for a childhood photo", async () => {
    api.mockResolvedValueOnce({ ok: true, memberId: "bea", firstName: "Bea", known: false, attendedAt: "2027-04-10T01:00:00.000Z" })
    show({ walkIn: true })
    typeBirthday(YOUNG_ADULT)
    expect(screen.getByText(/childhood photo/)).toHaveTextContent("(optional)")
    await userEvent.click(consent())
    await send("Check them in")
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(api).toHaveBeenCalledTimes(1)
    expect(sent()).toMatchObject({ walkIn: true, memberId: "bea" })
    expect(onSent.mock.calls[0][0].person).toMatchObject({ state: "attended", attendedAt: "2027-04-10T01:00:00.000Z" })
  })
})

describe("someone new on the retreat form", () => {
  const typeName = async (first: string, last = "Ramos") => {
    await userEvent.type(screen.getByLabelText("First name"), first)
    await userEvent.type(screen.getByLabelText("Last name"), last)
  }
  const typeMother = async (number = "0918 555 7777") => {
    await userEvent.type(screen.getByLabelText("Their name"), "Mrs. Ramos")
    await userEvent.type(screen.getByLabelText("Their cellphone number"), number)
  }
  const agree = async () => {
    for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box)
  }

  it("can be thirteen, with no phone and no email", async () => {
    show({ person: null })
    await typeName("Migoy")
    typeBirthday(["4", "4", "2013"])
    await typeMother()
    await agree()
    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent()).toMatchObject({ email: "", member: { first_name: "Migoy", contact_number: "" }, retreat: { guardian_contact: "0918 555 7777" } })
    expect(sent().clientId).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("is the same card when it's sent again, and another one for the next person", async () => {
    api.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    const first = show({ person: null })
    await typeName("Migoy")
    typeBirthday(["4", "4", "2013"])
    await typeMother()
    await agree()
    await send()
    expect(await screen.findByText(/No signal/)).toBeInTheDocument()
    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    const [one, two] = api.mock.calls.map(([, options]) => options.body.clientId)
    expect(two).toBe(one)
    first.unmount()

    show({ person: null })
    await typeName("Totoy")
    typeBirthday(["4", "4", "2012"])
    await typeMother()
    await agree()
    await send()
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3))
    expect(api.mock.calls[2][1].body.clientId).not.toBe(one)
  })

  it("is told whose answers were kept on a shared phone, and can start over", async () => {
    const onStartOver = vi.fn()
    const first = show({ person: null })
    await typeName("Migoy")
    expect(screen.queryByText(/We kept what/)).not.toBeInTheDocument()
    first.unmount()

    show({ person: null, onStartOver })
    expect(await screen.findByText(/We kept what/)).toHaveTextContent("We kept what Migoy started typing.")
    await userEvent.click(screen.getByRole("button", { name: "Not you? Start over" }))
    expect(onStartOver).toHaveBeenCalled()
    expect(sessionStorage).toHaveLength(0)
  })

  it("reads what's wrong with a number or an email right under it", async () => {
    api.mockRejectedValueOnce(new ApiFailure("Someone on our list already uses this email.", 409, undefined, { field: "email" }))
    show({ person: null })
    await typeName("Migoy")
    await userEvent.type(screen.getByLabelText(/^Cellphone number/), "0917 555")
    typeBirthday(["4", "4", "2013"])
    await typeMother("0918 444 555")
    await agree()
    await send()
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByLabelText(/^Cellphone number/)).toHaveAccessibleDescription(/That has 7 digits/)
    expect(screen.getByLabelText("Their cellphone number")).toHaveAccessibleDescription(/That has 10 digits/)

    await userEvent.clear(screen.getByLabelText(/^Cellphone number/))
    await userEvent.type(screen.getByLabelText("Their cellphone number"), "6")
    await userEvent.type(screen.getByLabelText(/^Email/), "family@example.com")
    await send()
    await waitFor(() => expect(screen.getByLabelText(/^Email/)).toHaveAccessibleDescription(/already uses this email/))
    expect(screen.getByLabelText(/^Email/)).toHaveFocus()
    expect(onSent).not.toHaveBeenCalled()
  })

  it("stops seeing problems that their birthday has settled", async () => {
    show({ person: null })
    await send()
    for (const words of ["Pick one.", "Add your cellphone number.", "Add your birthday."]) expect(screen.getByText(words)).toBeInTheDocument()

    typeBirthday(["3", "4", "2011"])
    expect(screen.getByRole("radio", { name: /Youth/ })).toBeChecked()
    for (const words of ["Pick one.", "Add your cellphone number.", "Add your birthday."]) expect(screen.queryByText(words)).not.toBeInTheDocument()

    // And the other way round: nothing left over from when they were 15.
    await typeName("Migoy")
    await userEvent.click(consent())
    await send()
    expect(screen.getByText("Add your parent or guardian's name.")).toBeInTheDocument()
    typeBirthday(YOUNG_ADULT)
    expect(screen.queryByText("Something above still needs fixing.")).not.toBeInTheDocument()
  })

  it("stops being asked for a photo once they've picked a group that doesn't need one", async () => {
    show()
    typeBirthday(YOUNG_ADULT)
    await userEvent.click(consent())
    await send()
    expect(screen.getByText(/need to add a photo/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: /Core/ }))
    expect(screen.queryByText(/need to add a photo/)).not.toBeInTheDocument()
  })
})

describe("someone who was found on the retreat form", () => {
  it("can say it isn't them, and leaves nothing of theirs behind", async () => {
    const onNotMe = vi.fn()
    show({ onNotMe })
    typeBirthday(["5", "1", "2010"])
    expect(sessionStorage).toHaveLength(1)
    await userEvent.click(screen.getByRole("button", { name: "That's not me" }))
    expect(onNotMe).toHaveBeenCalled()
    expect(sessionStorage).toHaveLength(0)
  })

  it("is told under the birthday when it isn't the one we have", async () => {
    api.mockRejectedValueOnce(new ApiFailure("That birthday doesn't match what we have.", 403, undefined, { field: "birthdate" }))
    show({ person: { ...BEA, core: true } })
    typeBirthday(YOUNG_ADULT)
    await userEvent.click(consent())
    await send()
    await waitFor(() => expect(screen.getByLabelText("Day")).toHaveAccessibleDescription(/doesn't match/))
    expect(onSent).not.toHaveBeenCalled()
  })
})
