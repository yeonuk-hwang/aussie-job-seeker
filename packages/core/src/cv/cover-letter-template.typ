// Cover Letter Template — custom design
// Originally from simple-xd-resume, replaced with custom in-house template.

#import "@preview/fontawesome:0.6.0": fa-icon
#import "@preview/datify:1.0.0": custom-date-format

#let icon-tel = box(fa-icon("phone"))
#let icon-email = box(fa-icon("envelope"))
#let icon-github = box(fa-icon("github"))
#let icon-linkedin = box(fa-icon("linkedin"))
#let icon-webpage = box(fa-icon("globe"))
#let icon-location = box(fa-icon("location-dot"))
#let icon-telegram = box(fa-icon("telegram"))

#let show-email(email: str) = {
  set text(style: "italic")
  if email != "" and email != none {
    link("mailto:" + email)[#email]
  } else {
    ""
  }
}

#let make-header(
  date: datetime.today(),
  author-firstname: str,
  author-lastname: str,
  author-email: str,
  author-phone: str,
  author-location: str,
  author-website: str,
  author-headlines: array,
) = {
  [= #author-firstname #author-lastname]

  text(
    author-headlines.map(item => item.name).join(" / "),
    style: "italic",
  )

  grid(
    columns: (1em, 1fr),
    column-gutter: 0.5em,
    gutter: 0.5em,
    ..{
      let items = ()
      if author-location != "" and author-location != none {
        items.push(icon-location)
        items.push([#author-location])
      }
      if author-website != "" and author-website != none {
        items.push(icon-webpage)
        items.push(link(author-website)[#author-website])
      }
      if author-phone != "" and author-phone != none {
        items.push(icon-tel)
        items.push(link("tel:" + author-phone)[#author-phone])
      }
      if author-email != "" and author-email != none {
        items.push(icon-email)
        items.push(link("mailto:" + author-email)[#author-email])
      }
      items
    },
  )

  line(length: 100%, stroke: 0.05em)
}

#let make-salutation(
  date: datetime,
  recipient-name: str,
) = {
  custom-date-format(date, pattern: "long")
  linebreak()

  recipient-name
  linebreak()
  linebreak()
}

#let make-closing(
  author-firstname: str,
  author-lastname: str,
) = {
  linebreak()
  linebreak()
  [Best Regards,]
  linebreak()
  [#author-firstname #author-lastname]
}

#let make-body(body) = {
  set par(justify: true, linebreaks: "optimized")
  body
}

#let make-cover-letter(
  author-email: str,
  author-firstname: str,
  author-headlines: array,
  author-lastname: str,
  author-location: str,
  author-phone: str,
  author-website: str,
  body,
  date: datetime.today(),
  font: "Source Sans 3",
  margin: auto,
  recipient-name: str,
) = {
  set page(
    margin: (top: margin, bottom: margin, left: margin, right: margin),
  )
  set text(font: font)
  set align(horizon)

  show heading: set text(size: 2em, weight: "light")

  let header = make-header(
    author-firstname: author-firstname,
    author-lastname: author-lastname,
    author-email: author-email,
    author-phone: author-phone,
    author-location: author-location,
    author-website: author-website,
    author-headlines: author-headlines,
  )

  let salutation = make-salutation(
    date: date,
    recipient-name: recipient-name,
  )

  let body = make-body(body)

  let closing = make-closing(
    author-firstname: author-firstname,
    author-lastname: author-lastname,
  )

  header

  set text(weight: "light")

  salutation

  body

  closing
}
