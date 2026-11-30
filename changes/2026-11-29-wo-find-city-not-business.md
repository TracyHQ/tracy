- **Find never lists a city as a business; Search after a pick searches the picked area** - Website Opportunities - #784 - `fix/wo-demo-finish-unasked` - 2026-11-29
  **Affects:** Find (`POST /api/website-opportunities/search`, intent `place`) and the Find box on every CMS.
  - `searchNamedPlaces` now always asks for `places.types`. It judges an area, and a geographic place in general, by `primaryType` or, when Google names none, by `types`. A place typed `establishment` is always a business. A business with no `primaryType` stays, and its kind is read from its types.
  - Pressing Search while the box still shows a picked suggestion (or a remembered place) runs that pick's own area (`submitArea`). Words the person typed are still searched as a business name.
  **Why:** dev 29/11. The user picked "Nha Trang, Khanh Hoa, Vietnam", then pressed Search. Google answered the city with `primaryType: null`, and the city was listed as the only "business".
