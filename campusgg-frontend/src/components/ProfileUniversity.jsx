import { GraduationCap } from 'lucide-react'
import './ProfileUniversity.css'

export default function ProfileUniversity({ name }) {
  if (!name) return null
  return (
    <span className="profile-university">
      <GraduationCap size={16} aria-hidden="true" />
      <span><span className="sr-only">University: </span>{name}</span>
    </span>
  )
}
