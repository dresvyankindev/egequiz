'use client';

import React from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Link } from '@heroui/react';
import { cn } from '../lib/utils/cn';

const markdownComponents: Components = {
  table: ({ children, ...props }) => (
    <div className="my-4 w-full overflow-x-auto rounded-xl border border-border">
      <table {...props}>{children}</table>
    </div>
  ),
  a: ({ children, href, className }) => {
    const isExternal =
      typeof href === 'string' &&
      (href.startsWith('http://') || href.startsWith('https://'));

    return (
      <Link
        href={href}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noreferrer' : undefined}
        className={cn(
          'inline text-quiz-title-end underline-offset-4 hover:underline',
          className,
        )}
      >
        {children}
      </Link>
    );
  },
  img: ({ src, alt, className, ...props }) => (
    <img
      src={src}
      alt={alt ?? ''}
      loading="lazy"
      className={cn(
        'my-4 max-h-96 max-w-full h-auto rounded-2xl border border-border object-contain dark:bg-white/95 dark:p-2',
        className,
      )}
      {...props}
    />
  ),
};

export interface MarkdownContentProps {
  children: string;
  className?: string;
}

export function MarkdownContent({ children, className }: MarkdownContentProps) {
  return (
    <div className={cn('prose max-w-none markdown', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={markdownComponents}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

export default MarkdownContent;
