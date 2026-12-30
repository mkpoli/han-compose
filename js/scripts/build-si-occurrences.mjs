import { indexOccurrences } from './index-occurrences.mjs'
import { siForms } from '../src/si-forms.js'

indexOccurrences('si', siForms.map(f => f.text), siForms.flatMap(f => f.aliases))
