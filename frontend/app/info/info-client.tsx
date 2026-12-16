import React from 'react'
import Markdown from 'react-markdown' 
import remarkGfm from 'remark-gfm'
 
const InfoClient = ({ info }: { info: string }) => {
  return (
    <div className="prose markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
      >
        {info}
      </Markdown>
    </div>
  )
}

export default InfoClient