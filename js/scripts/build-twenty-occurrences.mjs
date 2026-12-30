import { indexOccurrences } from './index-occurrences.mjs'
import { twentyFamily } from '../src/twenty-catalogue.js'

// The J path through 散 retains 攵 as a selectable sibling of 龷.
indexOccurrences('twenty', twentyFamily.subjects, [], { 𧽾: 'J' })
