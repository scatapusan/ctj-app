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
const send = (name = "Sasama ako") => userEvent.click(screen.getByRole("button", { name }))
const pickPhoto = (container: HTMLElement) =>
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [new File(["x"], "baby.jpg", { type: "image/jpeg" })] },
  })
const sent = () => api.mock.calls[0][1].body

beforeEach(() => {
  api.mockReset().mockResolvedValue({ ok: true, memberId: "bea" })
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
    expect(screen.getByLabelText("Pangalan nila")).toHaveFocus()

    await userEvent.type(screen.getByLabelText("Pangalan nila"), "Mrs. Santiago")
    await userEvent.type(screen.getByLabelText("Cellphone number nila"), "0918 555 0200")
    await send()
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent().retreat).toMatchObject({ category: "youth", guardian_name: "Mrs. Santiago", guardian_contact: "0918 555 0200" })
  })

  it("asks an under-18 to confirm their guardian knows", async () => {
    show()
    typeBirthday(MINOR)
    await userEvent.type(screen.getByLabelText("Pangalan nila"), "Mrs. Santiago")
    await userEvent.type(screen.getByLabelText("Cellphone number nila"), "0918 555 0200")
    await userEvent.click(consent())
    await send()
    expect(api).not.toHaveBeenCalled()
  })

  it("doesn't ask again for a guardian who is on file, but won't mix two people's details", async () => {
    show({ onFile: { ...ON_FILE, has_guardian: true } })
    typeBirthday(MINOR)
    await userEvent.type(screen.getByLabelText(/Pangalan nila/), "Lola Nene")
    await send("I-save")
    expect(api).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText(/Pangalan nila/))
    await send("I-save")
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
    expect(screen.getByText(/Kailangan ng photo/)).toBeInTheDocument()
    first.unmount()

    show({ onFile: { ...ON_FILE, category: "ya", has_baby_photo: true } })
    typeBirthday(YOUNG_ADULT)
    await send("I-save")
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
    await send("I-save")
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

    expect(await screen.findByText(/Hindi na-send ang photo.*No signal/)).toBeInTheDocument()
    expect(api).not.toHaveBeenCalled()
    expect(screen.getByLabelText("First name")).toHaveValue("Bea")
    expect(screen.getByLabelText("Email")).toHaveValue("bea@example.com")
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
    expect(screen.getByText(/Para sa 12 pataas/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Sasama ako" })).not.toBeInTheDocument()
  })

  it("marks a walk-in as here even if they turn out to be signed up already", async () => {
    api.mockRejectedValueOnce(new ApiFailure("You're already registered for this event.", 409, "ALREADY_REGISTERED"))
    show({ walkIn: true, person: { ...BEA, core: true } })
    typeBirthday(YOUNG_ADULT)
    await userEvent.click(consent())
    await send("Check them in")
    await waitFor(() => expect(onSent).toHaveBeenCalled())
    expect(sent().walkIn).toBe(true)
    expect(api).toHaveBeenLastCalledWith("/api/admin/checkin", { method: "POST", body: { eventId: "retreat-1", memberId: "bea" } })
    expect(onSent.mock.calls[0][0].person.state).toBe("attended")
  })
})
