import { PERSON_IDS } from './ops'
import { PersonTile, fromFeatured, useProfile } from './profile'

// The four featured people, on the same card a search uses. Each opens that person's full type.
export function PeopleGallery() {
  const [open, dialog] = useProfile()
  return (
    <div className="@container">
      <ul className="grid grid-cols-2 gap-2.5 @[560px]:grid-cols-4">
        {PERSON_IDS.map((id) => (
          <li key={id}>
            <PersonTile person={fromFeatured(id)} onOpen={open} />
          </li>
        ))}
      </ul>
      {dialog}
    </div>
  )
}
