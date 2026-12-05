'use client'

import type {ComponentProps} from 'react'
import {CheckIcon, CopyIcon} from 'lucide-react'
import {useCopyToClipboard} from '@/hooks/use-copy-to-clipboard'
import {Button} from '@/components/ui/button'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'

type CopyButtonProps = Omit<
  ComponentProps<typeof Button>,
  'onClick' | 'children'
> & {
  /** The text written to the clipboard. */
  content: string
  /** Tooltip shown before copying. */
  label?: string
}

/**
 * Icon-only copy button with copied feedback, after ReUI's c-button-42: the
 * icon swaps to a check and the tooltip to "Copied" for a moment after a
 * successful copy.
 */
function CopyButton({
  content,
  label = 'Copy',
  variant = 'outline',
  size = 'icon',
  ...props
}: CopyButtonProps) {
  const {isCopied, copyToClipboard} = useCopyToClipboard({timeout: 1500})

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={variant}
            size={size}
            aria-label={isCopied ? 'Copied' : label}
            onClick={() => copyToClipboard(content)}
            {...props}
          >
            {isCopied ? (
              <CheckIcon
                aria-hidden="true"
                className="text-green-600 dark:text-green-500"
              />
            ) : (
              <CopyIcon aria-hidden="true" />
            )}
          </Button>
        }
      />
      <TooltipContent>{isCopied ? 'Copied' : label}</TooltipContent>
    </Tooltip>
  )
}

export {CopyButton}
