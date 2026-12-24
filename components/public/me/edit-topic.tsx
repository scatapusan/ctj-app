"use client"

import { useId, useState } from "react"
import { AskPin } from "@/components/public/me/ask-pin"
import type { Profile } from "@/components/public/me/profile"
import type { FieldKey, Topic, TopicField } from "@/components/public/me/topics"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { PhotoField } from "@/components/ui/photo-field"
import { Sheet } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import type { Member } from "@/lib/types"
import { uploadPhoto } from "@/lib/upload-photo"

type Problems = Partial<Record<FieldKey | "photo", string>>

interface EditTopicProps {
  topic: Topic
  member: Member
  pin: string
  onClose: () => void
  onSaved: (member: Member) => void
  /** Their PIN was changed somewhere else, and they've just typed the new one. */
  onPin: (pin: string, profile: Profile) => void
}

/** One topic of someone's details. Sends only what they changed, and stays open until it's saved. */
export function EditTopic({ topic, member, pin, onClose, onSaved, onPin }: EditTopicProps) {
  const formId = useId()
  const [typed, setTyped] = useState<Partial<Record<FieldKey, string>>>({})
  const [photo, setPhoto] = useState<File | null>(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [birthdayUnfinished, setBirthdayUnfinished] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinChanged, setPinChanged] = useState(false)

  const hasPhoto = topic.key === "me"
  const onFile = (key: FieldKey) => member[key] ?? ""
  const value = (key: FieldKey) => typed[key] ?? onFile(key)
  const changes = Object.fromEntries(Object.entries(typed).filter(([key, text]) => text.trim() !== onFile(key as FieldKey)))
  const dirty = Object.keys(changes).length > 0 || photo !== null || removePhoto || birthdayUnfinished

  function change(key: FieldKey, text: string) {
    setTyped((now) => ({ ...now, [key]: text }))
    setProblems((now) => ({ ...now, [key]: undefined }))
  }

  function findProblems(): Problems {
    const found: Problems = {}
    for (const field of topic.fields) {
      if (field.required && !value(field.key).trim()) found[field.key] = `We need your ${field.label.toLowerCase()}.`
      if (field.kind === "birthday" && birthdayUnfinished) found[field.key] = "Finish your birthday: day, month and the full year."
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
          setProblems({ photo: `The photo wasn't sent. ${messageOf(failure)}` })
          return
        }
      } else if (removePhoto) input.photo_url = null
      const saved = await api<{ member: Member }>("/api/attend/profile", {
        method: "PUT",
        body: { memberId: member.id, pin: withPin, member: input },
      })
      onSaved(saved.member)
    } catch (failure) {
      if (failure instanceof ApiFailure && (failure.status === 401 || failure.status === 409)) setPinChanged(true)
      else setError(`Not saved. ${messageOf(failure)}`)
    } finally {
      setBusy(false)
    }
  }

  if (pinChanged) {
    return (
      <Sheet
        open
        onClose={onClose}
        dismissible={false}
        title="Your PIN again, please"
        description="Your PIN was changed. What you typed is still here, and it saves after this."
      >
        <AskPin
          memberId={member.id}
          onOpen={(newPin, profile) => {
            onPin(newPin, profile)
            setPinChanged(false)
            void save(newPin)
          }}
        />
        <Button variant="ghost" className="mt-2 w-full" onClick={onClose}>
          Don&apos;t save
        </Button>
      </Sheet>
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
        {topic.key === "contact" && (
          <Field label="Email" hint="You check in with this. A leader can change it for you.">
            <Input readOnly value={member.email} />
          </Field>
        )}
        {topic.fields.map((field) => (
          <div key={field.key} data-field={field.key}>
            {field.kind === "birthday" ? (
              <BirthdayField
                optional
                value={value(field.key).slice(0, 10)}
                error={problems[field.key]}
                onChange={(day, unfinished) => {
                  change(field.key, day)
                  setBirthdayUnfinished(unfinished)
                }}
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
    <Field label={field.label} optional={!field.required} error={error}>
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
