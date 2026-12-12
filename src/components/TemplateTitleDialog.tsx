import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { answerTemplateTitle, useTemplateTitleRequest } from '@/lib/template-title'

/** Asks what a note from a template is called, so the template's {{title}} can be filled in (lib/template-title.ts) */
export function TemplateTitleDialog() {
  const request = useTemplateTitleRequest()
  const [title, setTitle] = useState('')
  const answer = (value: string | null) => {
    setTitle('')
    void answerTemplateTitle(value)
  }
  return (
    <Dialog open={!!request} onOpenChange={(open) => !open && answer(null)}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            answer(title)
          }}
        >
          <DialogHeader>
            <DialogTitle>Name the new note</DialogTitle>
            <DialogDescription className="truncate">From the template “{request?.name}”</DialogDescription>
          </DialogHeader>
          <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled" aria-label="Title of the new note" />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => answer(null)}>
              Cancel
            </Button>
            <Button type="submit">Create note</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
