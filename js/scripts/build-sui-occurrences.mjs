import { indexOccurrences } from './index-occurrences.mjs'
import { suiForms } from '../src/sui-forms.js'

// Use the regional descriptions that also expose 廿 (directly or in 甘).
const forms = suiForms.filter(f => !f.text.startsWith('&'))
indexOccurrences('sui', forms.map(f => f.text), forms.flatMap(f => f.aliases), { 𣀱: 'T', 𪐒: 'J' })
