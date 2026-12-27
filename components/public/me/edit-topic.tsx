"use client"

import { useEffect, useId, useState } from "react"
import { PinAgain, wantsPin } from "@/components/public/me/pin-again"
import type { Profile } from "@/components/public/me/profile"
import type { FieldKey, Topic, TopicField } from "@/components/public/me/topics"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { PhotoField } from "@/components/ui/photo-field"
import { Sheet } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { api, messageOf } from "@/lib/api-client"
import { numberProblem } from "@/lib/mobile"
import { isGuestEmail } from "@/lib/new-person"
import { toast } from "@/lib/toast"
import type { Member } from "@/lib/types"
import { uploadPhoto } from "@/lib/upload-photo"

type Problems = Partial<Record<FieldKey | "photo", string>>

/** What they've typed and not saved yet. */
export type Typing = Partial<Record<FieldKey, string>>

interface EditTopicProps {
  topic: Topic
  member: Member
  pin: string
  /** To carry on with, if the page locked itself while they were typing. */
  typedBefore?: Typing
  /** Every time something changes, in case that happens. */
  onTyping: (typed: Typing) => void
  onClose: () => void
  onSaved: (member: Member) => void
  /** Their PIN was changed somewhere else, and they've just typed the new one. */
  onPin: (pin: string, profile: Profile) => void
}

/** One topic of someone's details. Sends only what they changed, and stays open until it's saved. */
export function EditTopic({ topic, member, pin, typedBefore, onTyping, onClose, onSaved, onPin }: EditTopicProps) {
  const formId = useId()
  const here = useIsHere()
  const [typed, setTyped] = useState(typedBefore ?? {})
  const [photo, setPhoto] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [birthdayUnfinished, setBirthdayUnfinished] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinChanged, setPinChanged] = useState(false)

  // A sheet that opens selects what's in its first box. With their words back in
  // there, the next letter they typed would wipe them, so the cursor goes behind.
  useEffect(() => {
    if (!typedBefore) return
    const timer = setTimeout(() => {
      const box = document.activeElement
      if (box instanceof HTMLInputElement) box.setSelectionRange(box.value.length, box.value.length)
    })
    return () => clearTimeout(timer)
  }, [typedBefore])

  const hasPhoto = topic.key === "me"
  const onFile = (key: FieldKey) => member[key] ?? ""
  const value = (key: FieldKey) => typed[key] ?? onFile(key)
  const changes = Object.fromEntries(Object.entries(typed).filter(([key, text]) => text.trim() !== onFile(key as FieldKey)))
  const dirty = Object.keys(changes).length > 0 || photo !== null || removePhoto || birthdayUnfinished

  function change(key: FieldKey, text: string) {
    const next = { ...typed, [key]: text }
    setTyped(next)
    onTyping(next)
    setProblems((now) => ({ ...now, [key]: undefined }))
  }

  function changeBirthday(day: string, unfinished: boolean) {
    change("birthdate", day)
    setBirthdayUnfinished(unfinished)
    // Half a birthday is empty until it's a date. Put back like that, it would wipe the one we have.
    if (unfinished) onTyping({ ...typed, birthdate: onFile("birthdate") })
  }

  function findProblems(): Problems {
    const found: Problems = {}
    for (const field of topic.fields) {
      if (field.required && !value(field.key).trim()) found[field.key] = `We need your ${field.label.toLowerCase()}.`
      if (field.kind === "birthday" && birthdayUnfinished) found[field.key] = "Finish your birthday: day, month and the full year."
      // Only a number they've just typed. One saved badly long ago mustn't stop them from changing something else.
      const number = field.kind === "mobile" && numberProblem(changes[field.key], { cellphoneOnly: field.key === "contact_number" })
      if (number) found[field.key] = number
    }
    return found
  }

  async function save(withPin: string) {
    if (busy) return
    setError(null)
    const found = findProblems()
    setProblems(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.getElementById(formId)?.querySelector<HTMLElement>(`[data-field="${first}"] :is(input, select)`)?.focus()
      return
    }
    if (!dirty) return onClose()

    setBusy(true)
    try {
      const input: Record<string, string | null> = { ...changes }
      if (photo) {
        try {
          input.photo_url = await uploadPhoto(photo, "profile")
        } catch (failure) {
          setProblems({ photo: "This photo wasn't sent." })
          // The photo is at the top, and they're down here. Nothing else was saved either.
          setError(`Not saved, because the photo wasn't sent. ${messageOf(failure)}`)
          return
        }
      } else if (removePhoto) input.photo_url = null
      const saved = await api<{ member: Member }>("/api/attend/profile", {
        method: "PUT",
        body: { memberId: member.id, pin: withPin, member: input },
      })
      onSaved(saved.member)
    } catch (failure) {
      // They went back while it was saving, so there's no sheet left to say it in.
      if (!here.current) toast.error("Your changes weren't saved", { description: messageOf(failure) })
      else if (wantsPin(failure)) setPinChanged(true)
      else setError(`Not saved. ${messageOf(failure)}`)
    } finally {
      setBusy(false)
    }
  }

  if (pinChanged) {
    return (
      <PinAgain
        memberId={member.id}
        onClose={onClose}
        onOpen={(newPin, profile) => {
          onPin(newPin, profile)
          setPinChanged(false)
          void save(newPin)
        }}
      />
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      dismissible={!dirty}
      title={topic.title}
      footer={
        <div className="space-y-3">
          <FormError>{error}</FormError>
          <div className="grid grid-cols-[auto_1fr] gap-3">
            <Button variant="outline" size="lg" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form={formId} size="lg" busy={busy} busyLabel="Saving">
              Save
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={formId}
        noValidate
        className="space-y-4 pt-1"
        onSubmit={(event) => {
          event.preventDefault()
          void save(pin)
        }}
      >
        {hasPhoto && (
          <div>
            <PhotoField
              label="Your photo"
              optional
              shape="circle"
              hint="So leaders know who you are."
              error={problems.photo}
              file={photo}
              currentUrl={removePhoto ? null : member.photo_url}
              onFile={(file) => {
                setPhoto(file)
                setRemovePhoto(false)
                setProblems((now) => ({ ...now, photo: undefined }))
              }}
              disabled={busy}
            />
            {member.photo_url && !photo && (
              <Button variant="link" size="sm" disabled={busy} onClick={() => setRemovePhoto(!removePhoto)}>
                {removePhoto ? "Put the photo back" : "Remove the photo"}
              </Button>
            )}
          </div>
        )}
        {topic.key === "contact" &&
          (isGuestEmail(member.email) ? (
            <p className="text-[0.9375rem] text-muted-foreground">
              You check in with your {!member.contact_number && "parent or guardian's "}number. A leader can add an email for you.
            </p>
          ) : (
            <Field label="Email" hint="You check in with this. To change it, tell a leader. An admin can do it for you.">
              <Input readOnly value={member.email} />
            </Field>
          ))}
        {topic.fields.map((field) => (
          <div key={field.key} data-field={field.key}>
            {field.kind === "birthday" ? (
              <BirthdayField
                optional
                value={value(field.key).slice(0, 10)}
                error={problems[field.key]}
                onChange={changeBirthday}
              />
            ) : (
              <TextField field={field} value={value(field.key)} error={problems[field.key]} onChange={(text) => change(field.key, text)} />
            )}
          </div>
        ))}
      </form>
    </Sheet>
  )
}

function TextField({
  field,
  value,
  error,
  onChange,
}: {
  field: TopicField
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const common = {
    value,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => onChange(event.target.value),
  }
  const text = { maxLength: field.maxLength, placeholder: field.placeholder, autoComplete: field.autoComplete ?? "off" }
  return (
    <Field label={field.label} optional={!field.required} error={error} hint={field.hint}>
      {field.kind === "gender" ? (
        <NativeSelect {...common}>
          <option value="">Pick one</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </NativeSelect>
      ) : field.kind === "long" ? (
        <Textarea {...common} {...text} />
      ) : field.kind === "mobile" ? (
        <Input type="tel" inputMode="tel" {...common} {...text} placeholder="0917 123 4567" maxLength={40} />
      ) : (
        <Input {...common} {...text} />
      )}
    </Field>
  )
}
