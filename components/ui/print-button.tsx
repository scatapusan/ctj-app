"use client"

import { Button } from "@/components/ui/button"
import { print } from "@/lib/save-file"

export const PrintButton = () => (
  <Button variant="outline" onClick={print}>
    Print
  </Button>
)
