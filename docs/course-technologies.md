# Technologies and knowledge covered in class

Reference for D-42: FENSpace uses only what this list marks Taught or Shown. Gaps are handled as described in D-44 in [decisions.md](decisions.md). Copied 2026-12-23.

This list covers 21 presentations: general web development, HTML, CSS, JavaScript, jQuery, TypeScript, React and backend development.

## At a glance

The decks support a full-stack app: a React and TypeScript front end built with Vite, and an Express API with a database. SQLite is fully taught. PostgreSQL with Prisma appears in slide code only. The main gaps are sending data to the API with `fetch()`, reading `req.params`, page layout and login.

Each item has one of three levels:

- **Taught**: explained on a slide, with syntax or an example. Safe to use.
- **Shown**: appears in slide code or a figure without its own explanation. Probably fine, but confirm with the instructor.
- **Named**: mentioned only. Treat as not covered.

Items with no label in the sections below are Taught.

Slide references use a deck code and slide number, so `BE 31` is slide 31 of the backend deck. The codes are listed under Sources.

| Technology                     | Level  | Use it for                                          | Main slides         |
| ------------------------------ | ------ | --------------------------------------------------- | ------------------- |
| HTML5                          | Taught | Page structure, tables, forms                       | W3, W5              |
| CSS (incl. CSS3 and variables) | Taught | Styling, box model, text; not page layout           | W4, W5              |
| CSS Modules                    | Taught | Styles scoped to one component                      | R3 36               |
| JavaScript in the browser      | Taught | Logic, DOM, events, forms, filtering, sorting       | JS1–JS6, JS12, JS13 |
| Async JavaScript               | Taught | Callbacks, Promises, async/await                    | BE 3–19             |
| Debugging tools                | Taught | Console, breakpoints, `try...catch...finally`       | JS10                |
| Browser APIs                   | Taught | Geolocation, web storage, history                   | JS9 15–44           |
| `fetch()`                      | Taught | Reading data (GET) only                             | R3 14–23            |
| TypeScript                     | Taught | Typing variables, functions, props, events          | TS                  |
| React                          | Taught | Components, JSX, props, state                       | R1, R2              |
| React Hooks                    | Taught | `useState`, `useEffect`, `useContext`, custom Hooks | R2 16–36            |
| React Router                   | Taught | Pages and URLs in a single-page app                 | R3 5–12             |
| Vite                           | Taught | Creating and running a React project, API proxy     | R1 3–4, R3 17       |
| jQuery                         | Taught | Content panels, show and hide, filtering, plugins   | JS11, JS12          |
| HTTP                           | Taught | Requests, responses, methods, status codes          | W2 30–36, BE 23–26  |
| Node.js                        | Taught | Running JavaScript on the server, `http` module     | BE 28–29            |
| npm                            | Taught | `package.json`, installing packages, scripts        | BE 30, 35, R1 3     |
| Express                        | Taught | Routing, middleware, JSON responses                 | BE 30–35, 48–49     |
| REST and JSON                  | Taught | API design                                          | BE 37–40            |
| SQLite with better-sqlite3     | Taught | Persistent storage                                  | BE 42–45, 50        |
| SQL                            | Taught | Create table, insert, select, update, delete        | BE 43–44            |
| cURL                           | Taught | Testing the API                                     | BE 21–22, 40        |
| nodemon                        | Taught | Restarting the server on save                       | BE 35               |
| Google Fonts                   | Taught | Web fonts                                           | W4 57–58            |
| Google Maps JavaScript API     | Taught | Embedding a styled map                              | JS9 56–62           |
| PostgreSQL and Prisma          | Shown  | Related tables, typed queries                       | R3 14–16, TS 5–6    |
| Express in TypeScript          | Shown  | One route in `src/index.ts`                         | R3 16               |
| jQuery UI, noUiSlider          | Shown  | Accordion widget, range slider                      | JS9 46–49, JS12 23  |
| Modernizr                      | Shown  | Feature detection                                   | JS9 13–14           |
| AngularJS                      | Shown  | One data-binding example                            | JS9 50–53           |
| Bootstrap, Foundation          | Named  | CSS frameworks                                      | W4 62               |
| MongoDB, MySQL, PHP, Apache    | Named  | Parts of the LAMP and MERN stacks                   | W2 45–46            |
| Git, GitHub                    | Named  | Key terms list only                                 | W5 49               |

## Web fundamentals

These are background concepts for explaining and justifying design choices.

### Internet and web architecture

- Internet vs. World Wide Web; circuit vs. packet switching; ARPANET, X.25, USENET, TCP/IP (W1 3–5)
- Birth of the web: URL, HTTP, web server, HTML, browser (W1 6)
- Web apps vs. desktop apps, with pros and cons (W1 7–8)
- Static sites, dynamic server-side sites, Web 2.0 (W1 9–13)
- Client-server model and the request-response loop (W1 17, 30)
- Server types: web, application, database, mail, media, authentication (W1 18)
- Server farms, load balancers, failover redundancy, racks, data centers, cloud servers, elastic provisioning (W1 19–21)
- Modem, router, ISP, Tier 1 networks, Internet backbone (W1 23–26)
- Roles and company types in web development (W1 27–29)

### Network protocols

- Four-layer model: link, Internet, transport, application (W2 5–13)
- MAC addresses, IPv4, IPv6, Port Address Translation (W2 6–9)
- TCP (ordered, acknowledged, retransmitted) vs. UDP (W2 10–12)
- Application protocols: HTTP, SSH, FTP, POP/IMAP/SMTP, DNS (W2 13)

### Domains and DNS

- Domain levels: top-level, second-level and subdomain; generic, country-code and internationalized TLDs (W2 16–19)
- Registrars, ICANN, WHOIS and the registration process (W2 20–21)
- Address resolution: local cache, DNS server, root, TLD and authoritative servers (W2 22–23)

### URLs and HTTP

- URL parts: protocol, domain, port, path, query string, fragment (W2 24–29)
- Default port 80 and custom ports such as 8080 (W2 26)
- Query strings: key-value pairs after `?`, separated by `&` (W2 28)
- Request headers: Host, User-Agent, cache settings. Response headers: Server, Last-Modified, Content-Type, encoding (W2 31)
- Methods: GET, POST, HEAD, PUT, PATCH, DELETE (W2 32–34, BE 25). CONNECT, TRACE and OPTIONS are Named.
- Status codes: 200, 201, 301, 304, 400, 401, 404, 414, 500, and the 2xx to 5xx families (W2 35–36, BE 26)

### Browsers and servers

- How a page loads: fetch HTML, parse it, fetch assets, render (W2 38–41)
- Performance measures: TTFB, FP, FCP, FMP, LCP, TTI, On Load, CLS (W2 42)
- Browser caching (W2 43)
- Application stacks: LAMP, MAMP, WAMP, MERN, WISA, JAM (W2 44–46)

## HTML

Every element and attribute found in the decks is listed here. Anything missing was not covered.

### Concepts

- Markup, elements, tags, attributes, empty elements, optional trailing slash (W3 3–9)
- Common attributes: class, id, style (W4 16, 22). Nesting rules; parent, child, sibling, ancestor, descendant; the DOM tree (W3 10–11, W4 20)
- Semantic markup and its benefits: maintainability, performance, accessibility, SEO (W3 12–13)
- Page titles for SEO: short, key words first, about 60 characters (W3 15)
- History: HTML 4.01, XHTML, HTML5, W3C, WHATWG (W3 4–7)

### Elements

| Group                  | Elements                                                                                                                                           | Slides                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Document               | `<!DOCTYPE html>`, `<html lang>`, `<head>`, `<body>`, `<title>`, `<meta charset>`                                                                  | W3 14–20                |
| Linked files           | `<link rel href>`, `<style>`, `<script src>`                                                                                                       | W3 16, W4 17–18, JS1 77 |
| Page sections          | `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<aside>`, `<footer>`, `<div>`                                                            | W3 27, 38–40            |
| Figures and disclosure | `<figure>`, `<figcaption>`, `<details>`, `<summary>` (accordion without JavaScript)                                                                | W3 41–42                |
| Text blocks            | `<h1>` to `<h6>`, `<p>`, `<hr>`, `<blockquote>`, `<address>`                                                                                       | W3 25–27, 43            |
| Inline text            | `<a>`, `<abbr>`, `<br>`, `<cite>`, `<code>`, `<em>`, `<mark>`, `<small>`, `<span>`, `<strong>`, `<time>`                                           | W3 33                   |
| Lists                  | `<ul>`, `<ol>`, `<li>`, `<dl>`, `<dt>`; nested lists. The slide omits \<dd>, which description lists also need.                                    | W3 37                   |
| Images                 | `<img>` with `src`, `alt`, `title`, `width`, `height`                                                                                              | W3 34                   |
| Tables                 | `<table>`, `<tr>`, `<td>`, `<th>`, `<caption>`, `<thead>`, `<tbody>`, `<tfoot>`, `<col>`, `<colgroup>`                                             | W5 3–7                  |
| Forms                  | `<form>`, `<input>`, `<label>`, `<button>`, `<select>`, `<option>`, `<optgroup>`, `<textarea>`, `<fieldset>`, `<legend>`, `<datalist>`, `<output>` | W5 15, 22               |

### Links, paths and entities

- Link types: external, internal, same-page, location on another page, email, phone, JavaScript, other programs (W3 29)
- Absolute URLs and relative paths: same, child, parent `../`, sibling and root `/` (W3 30–31)
- Character entities: `&nbsp;`, `&lt;`, `&gt;`, `&copy;`, `&euro;`, `&trade;` (W3 35–36)

### Tables

- `colspan` and `rowspan` (W5 5–6)
- `scope="col"` and `<caption>` for accessibility (W5 37)
- Tables should not be used for page layout (W5 8)

### Form inputs

| Purpose           | Input types                                         | Slides   |
| ----------------- | --------------------------------------------------- | -------- |
| Text              | `text`, `password`, `search`, `email`, `url`, `tel` | W5 23    |
| Choice            | `radio`, `checkbox`                                 | W5 27–28 |
| Buttons           | `submit`, `reset`, `button`, `image`                | W5 29–30 |
| Numbers and color | `number`, `range`, `color`                          | W5 32–33 |
| Dates and times   | `date`, `time`, `datetime-local`, `month`, `week`   | W5 34–35 |
| Other             | `file`, `hidden`                                    | W5 31    |

- Form attributes: `action`, `method`, `enctype="multipart/form-data"` (W5 18, 31)
- Field attributes: `name`, `value`, `id`, `placeholder`, `checked`, `selected`, `min`, `max`, `step` (W5 23–32, 39)
- `required` and `disabled` (JS13 19, 61), `autofocus` (Shown, JS13 48), `multiple` (R3 31)
- Custom `data-` attributes, on any element (JS12 26, 53)
- Label association with `for` and `id` (W5 38–39)
- GET vs. POST for forms, and why POST alone is not security (W5 19–21)
- URL encoding of form data (W5 17)
- Uneven browser support for HTML5 inputs; polyfills and feature detection (JS13 57–58)

### Form design, validation and accessibility

- Design rules: group related fields, clear labels, visible focus, one prominent primary button (W5 42)
- Validation types: required, data type, format, comparison, range, custom (W5 44)
- Error messages say what is wrong, where, and how to fix it (W5 45–46)
- Reducing errors: hints, tooltips, input masks, sensible defaults, better input types (W5 47)
- Three validation layers: HTML5, JavaScript, server. Server-side validation is essential (W5 48)
- WAI guidelines: text alternatives, adaptable content, keyboard access, navigation help (W5 36)

## CSS

Selectors, the cascade, the box model, text, tables, forms and CSS Modules are covered. Page layout is not taught: positioning appears only in slide code, and flexbox, grid and floats are only mentioned (W5 41).

### Core concepts

- Rules, selectors, declarations, properties, values, comments (W4 8–14)
- Inline, embedded and external styles; external is preferred (W4 15–18)
- Color values: names, RGB, hex, RGBA, HSL, HSLA (W4 12)
- Units: `px`, `em`, `rem`, `%`, `in`, `cm`, `pt` (W4 13, 16, 56)
- Cascade: inheritance, the `inherit` keyword, specificity, location (W4 33–37)
- Responsive design as an idea only; media queries are not shown (W4 4–5)

### Selectors

| Type                        | Syntax                                                                     | Slides          |
| --------------------------- | -------------------------------------------------------------------------- | --------------- |
| Element, universal, grouped | `p`, `*`, `p, div, aside`                                                  | W4 21           |
| Class and id                | `.circle`, `#first`                                                        | W4 22–23        |
| Attribute                   | `[title]`, `[a="b"]`, `[a~="b"]`, `[a^="b"]`, `[a*="b"]`, `[a$="b"]`       | W4 24–26        |
| Link and state              | `:link`, `:visited`, `:hover`, `:active`                                   | W4 28–29        |
| Position                    | `:first-child`, `:last-child`, `:nth-child()` with `2n`, `2n-1` and `even` | W4 28–29, W5 13 |
| Pseudo-elements             | `:first-letter`, `:first-line`, `::placeholder` (Shown)                    | W4 28, W5 40    |
| Combinators                 | descendant (space), child `>`, adjacent sibling `+`, general sibling `~`   | W4 30–32        |
| Root                        | `:root`                                                                    | W4 64           |

### Properties

| Area              | Properties and values                                                                                                                                       | Slides       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Background        | `background`, `background-attachment`, `-color`, `-image`, `-origin`, `-position`, `-repeat`, `-size` (`cover`, `contain`)                                  | W4 43–44     |
| Border and shadow | `border`, `border-style`, `border-width`, `border-color`, `border-radius`, single sides, `box-shadow`                                                       | W4 45, 48    |
| Spacing           | `margin`, `padding`, one- to four-value shorthand, collapsing margins                                                                                       | W4 46–48     |
| Size              | `width`, `height`, `min-width`, `min-height`, `max-width`, `max-height`, `box-sizing`                                                                       | W4 49–52     |
| Overflow          | `overflow`: `visible`, `hidden`, `scroll`, `auto`                                                                                                           | W4 51        |
| Font              | `font`, `font-family`, `font-style`, `font-size`, `font-variant`, `font-weight` (100–900)                                                                   | W4 53–58     |
| Text              | `color`, `letter-spacing`, `line-height`, `text-align`, `text-decoration`, `text-indent`, `text-shadow`, `text-transform`, `vertical-align`, `word-spacing` | W4 12, 59–60 |
| Lists             | `list-style-image`, `list-style-type`                                                                                                                       | W4 59        |
| Tables            | `border-collapse`, `border-spacing`, zebra rows, hover rows                                                                                                 | W5 9–13      |
| Forms             | `cursor: pointer`, `display: block` (Shown)                                                                                                                 | W5 40–41     |

### Positioning and visibility (Shown)

These appear in the content panel examples without their own explanation.

- `display: none` and `display: block` (JS11 21, 33)
- `position: absolute` and `position: relative`, with `top` and `left` (JS11 61, 76)
- `z-index` (JS11 44)
- `:after` with `content` (JS11 61)
- Centering with `top: 50%`, `left: 50%` and negative margins (JS11 61, 68)

### Other CSS topics

- Block vs. inline elements (W4 39–42)
- Web font stacks and generic families: serif, sans-serif, monospace, cursive, fantasy (W4 54–55)
- `@font-face`, `@import` and Google Fonts (W4 57)
- CSS variables with `--name`, `var()` and `calc()` (W4 64–66)
- CSS frameworks as a concept (W4 61–63)

## JavaScript

The JavaScript decks teach older syntax (`var`, `function`). The backend, React and TypeScript decks use modern syntax.

### Language basics

- Planning a script: define the goal, design the steps, code each step (JS1 7–13)
- Progressive enhancement: HTML for content, CSS for presentation, JavaScript for behavior (JS1 56–62)
- Linking with `<script src>`; scripts run where they appear in the HTML (JS1 76–79)
- Statements, semicolons, single-line and multi-line comments (JS2 3–14)
- Variables with `var`; assignment (JS2 15–26)
- Data types: numbers, strings, Booleans (JS2 27–34)
- Arrays: literals and index access (JS2 35–44)
- Arithmetic with `*` and string concatenation with `+` (JS2 45–62)

### Functions and objects

- Declaring and calling functions; parameters, arguments, `return` (JS3 3–25)
- Anonymous functions (JS6 38)
- Object literals: keys, values, properties, methods, `this` (JS3 26–35)
- Reading and updating with dot and bracket notation (JS3 36–51)
- Objects modelled as properties, events and methods (JS1 20–35)

### Decisions and loops

- `if` and `if...else` (JS4 6–16)
- Comparison: `==`, `!=`, `===`, `!==`, `>`, `<`, `>=`, `<=` (JS4 17–25)
- Logical: AND `&&`, OR `||`, NOT `!` (JS4 26–31)
- `switch` with `case`, `break`, `default` (JS4 32–38)
- `for` loops with a counter and `i++` (JS4 39–68)

### More operators and checks

- `else if` (Shown, JS13 35, 41)
- `for...in` loops over object keys (Shown, JS13 36, 77)
- Ternary, `condition ? a : b` (R2 11–12)
- `typeof` (TS 8, JS13 67)
- `in` operator and `hasOwnProperty()` (Shown, JS12 37, 60)

### Built-in objects

- Browser Object Model: `window.innerHeight`, `innerWidth`, `screenX`, `screenY`, `print()` (JS3 55); `location` (JS1 38)
- Document: `document.title`, `lastModified`, `URL`, `write()`, `getElementById()` (JS1 38, JS3 58)
- Strings: `length`, `toUpperCase()`, `toLowerCase()`, `charAt()` (JS3 61)

### DOM

| Task                   | Features                                                                                                          | Slides              |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------- |
| Node types             | Document, element, attribute and text nodes                                                                       | JS1 45–48, JS5 6–10 |
| Select                 | `getElementById()`, `getElementsByClassName()`, `getElementsByTagName()`, `querySelector()`, `querySelectorAll()` | JS5 13–18           |
| NodeLists              | Index access, `length`                                                                                            | JS5 19–22           |
| Traverse               | `parentNode`, `previousSibling`, `nextSibling`, `firstChild`, `lastChild`                                         | JS5 23–31           |
| Read and write content | `nodeValue`, `textContent`, `innerHTML`                                                                           | JS5 37–40           |
| Create                 | `createElement()`, `createTextNode()`, `appendChild()`                                                            | JS5 41, JS9 59      |
| Attributes             | `getAttribute()`, `hasAttribute()`, `setAttribute()`                                                              | JS5 46–48           |
| Security               | Cross-site scripting (XSS): validate input, escape output                                                         | JS5 42–45           |

### Events

- Interface: `load`, `unload`, `error`, `resize`, `scroll` (JS6 8)
- Keyboard: `keydown`, `keyup`, `keypress` (JS6 9)
- Mouse: `click`, `dblclick`, `mousedown`, `mouseup`, `mouseover`, `mouseout` (JS6 10)
- Focus: `focus`, `focusin`, `blur`, `focusout` (JS6 11)
- Form: `input`, `change`, `submit`, `reset`, `cut`, `copy`, `paste`, `select` (JS6 12)
- Binding: `addEventListener()` or `el.onblur`. HTML attributes such as `onblur=""` are marked “do not use” (JS6 20–35)
- Passing arguments through an anonymous function (JS6 36–39)
- Old Internet Explorer fallback with `attachEvent()` (JS6 40–42)
- Event bubbling and capturing (JS6 43–46)
- Event object: `target`, `type`, `cancelable`, `preventDefault()`, `stopPropagation()` (JS6 47–52)
- Event delegation (JS6 53–55)

### Forms in plain JavaScript

| Task                    | Features                                                                                                  | Slides     |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ---------- |
| Form element            | `action`, `method`, `name`, `elements`, `submit()`, `reset()`                                             | JS13 7     |
| Controls                | `value`, `type`, `name`, `disabled`, `checked`, `selected`, `form`, `defaultChecked`                      | JS13 8     |
| Control methods         | `focus()`, `blur()`, `select()`, `click()`                                                                | JS13 8     |
| Handle submit           | `preventDefault()`, then read `elements.username.value`                                                   | JS13 11–13 |
| Show or hide a password | Switch `type` between `password` and `text`                                                               | JS13 15–17 |
| Disable a button        | `disabled` and `className`                                                                                | JS13 19–21 |
| Checkboxes and radios   | `checked`; select all; reveal an extra field                                                              | JS13 23–29 |
| Select boxes            | `options`, `selectedIndex`, `length`, `multiple`, `selectedOptions`, `add()`, `remove()`; dependent lists | JS13 31–36 |
| Text areas              | Live character counter                                                                                    | JS13 38–41 |
| Validation              | Generic and custom checks; `required`; a `valid` object; all errors shown at once                         | JS13 59–77 |
| Regular expressions     | `.`, `[ ]`, `[^ ]`, `\d`, `\D`, `\w`, `\W`, `^`, `$`, `*`, `.test()`                                      | JS13 71–74 |

### Arrays, searching and sorting

- Arrays vs. objects: ordered items vs. named items (JS12 7)
- Add and remove: `push()`, `unshift()`, `pop()`, `shift()` (JS12 5)
- Loop and combine: `forEach()`, `concat()` (JS12 5, 12)
- `filter()` with a test function (JS12 14)
- `map()` (R2 13)
- `sort()` with compare functions for numbers, dates and text; `reverse()` (JS12 39–49, 55–59)
- Live search with `trim()`, `toLowerCase()` and `indexOf()` (JS12 33–37)
- Showing and hiding rows instead of rebuilding a table (JS12 17–22)
- Filtering by tags in `data-` attributes (JS12 26–30)
- Sorting a table by clicking its headers (JS12 50–60)
- Shown: `split()`, `replace()`, `Number()`, `Math.random()`, `Math.max()`, `join()`, `Array.from()` (JS11 51, JS12 28, 47, 55–56, R3 32–33)

### Errors and debugging

- Order of execution, global and function contexts, scope, the call stack (JS10 6–19)
- Exceptions and the `Error` object: `name`, `message`, file name, line number (JS10 20–25)
- Error types: `SyntaxError`, `ReferenceError`, `TypeError`, `RangeError`, `URIError`, `EvalError` (JS10 26)
- Debugging workflow: message, line, how far the script ran, variable values (JS10 27–31)
- Console: `log()`, `info()`, `warn()`, `error()`, `group()`, `groupEnd()`, `table()`, `assert()` (JS10 32–47)
- Breakpoints, stepping through code, the `debugger` keyword (JS10 48–58)
- `try`, `catch`, `finally` (JS10 59–64)

### Asynchronous JavaScript

- Single thread and event loop (BE 2, 11, 17)
- `setTimeout()`, callbacks and callback hell (BE 4–7)
- Promises: pending, fulfilled, rejected; `new Promise()`, `resolve`, `.then()`, `.catch()`, chaining (BE 8–10)
- `async` and `await`, with `try...catch` for errors (BE 11–19)
- `throw new Error()` (BE 12)

### Browser APIs

- Feature detection (JS9 10–14)
- Geolocation: `navigator.geolocation.getCurrentPosition(success, fail)`, `position.coords.latitude` and `longitude` (JS9 15–26)
- Web storage: `localStorage` and `sessionStorage` with `setItem()` and `getItem()` (JS9 29–34)
- History: `pushState()`, `back()`, `forward()`, `go()`, `popstate` event (JS9 35–44)
- Google Maps: loading the script, `mapOptions`, `LatLng`, `Map`, custom styles (JS9 56–62)

### Libraries and patterns

- jQuery UI accordion: `$(function() {})` and `.accordion()` (Shown, JS9 46–49)
- AngularJS: `ng-model` and `{{ name }}` (Shown, JS9 53)
- Model View Controller (MVC) (JS9 51–52)
- Separation of concerns, and content that still works without JavaScript (JS11 9–10)
- Self-running functions, `(function() { ... }());`, to keep variables private (Shown, JS11 46, JS13 13)
- Objects that expose only public methods, such as `modal.open()` (JS11 46–53)
- Caching loaded images in an object (JS11 64–70)
- Timers: `setTimeout()` and `clearTimeout()` (JS11 80)

### jQuery

These decks use jQuery without its introductory chapter (chapter 7).

| Area                   | Methods                                                                                             | Slides                           |
| ---------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------- |
| Select and traverse    | `$()`, `find()`, `next()`, `parent()`, `siblings()`, `eq()`, `not()`, `filter()`, `is()`, `index()` | JS11 22, 34, 79, JS12 29–30, 60  |
| Loop and convert       | `each()`, `$.each()`, `add()`, `toArray()`                                                          | JS12 6, 30                       |
| Events                 | `on()`, `off()`, delegated events                                                                   | JS11 22, 34, 53                  |
| Content                | `append()`, `appendTo()`, `after()`, `insertAfter()`, `text()`, `val()`, `empty()`, `detach()`      | JS11 46–53, JS12 13, 23, JS13 68 |
| Classes and attributes | `addClass()`, `removeClass()`, `toggleClass()`, `attr()`, `data()`, `css()`                         | JS11 34, 68–70, JS12 28, 59      |
| Show and animate       | `show()`, `hide()`, `toggle()`, `slideToggle()`, `fadeOut()`, `fadeTo()`, `animate()`, `stop()`     | JS11 18, 22, 68, 79              |
| Size                   | `width()`, `height()`, `outerWidth()`, `outerHeight()`, `scrollTop()`, `scrollLeft()`               | JS11 51                          |
| Plugins                | `$.fn.accordion`, returning `this` for chaining                                                     | JS11 82–86                       |

Content panels built with it: accordion, tabs, modal window, photo viewer, slider (JS11 3–81).

### Modern syntax that is Shown only

The backend, React and TypeScript decks use these throughout without introducing them:

- `const` and `let` (BE 13, R1 17, TS 6)
- Arrow functions (BE 4)
- Template literals (BE 29)
- Shorthand properties, `{ id: 1, name }` (BE 39)
- `new Date().toISOString()` (BE 29)

Object destructuring first appears unexplained in `const { name } = req.body` (BE 39). It is explained for React props (R2 22 notes).

## TypeScript

The TypeScript deck says TypeScript is used in all the class’s React and backend code.

- Why use it: errors caught before running, clearer code, better editor help (TS 2–3)
- Annotations for parameters, return values and variables (TS 4)
- Type inference (TS 5–6)
- Basic types: `string`, `number`, `boolean`, `null`, `undefined`, `Date` (TS 4–17, R2 35)
- `any` (avoid) vs. `unknown` (check first) (TS 7–9)
- Narrowing with `typeof` (TS 8)
- Union types, such as `string | null` (TS 10–11)
- Literal unions, such as `"loading" | "success" | "error"` (TS 14)
- Unions that carry their own data, narrowed by a shared `status` field (TS 15)
- Object types with `type`, optional `?` properties and `readonly` (TS 10, 13)
- Arrays: `string[]` and `Array<number>` (TS 13)
- Optional chaining `?.`, nullish coalescing `??`, non-null assertion `!` (TS 16)
- Default parameters, optional parameters, function types such as `() => void` (TS 17)
- Generics: `first<T>()`, `useState<Post[]>`, `Promise<Response>` (TS 18)
- Utility types: `Omit`, `Partial`, `Pick`, `Record` (TS 19)
- `type` vs. `interface`, including `extends`. The course uses `type` (TS 20)
- React types: `ReactNode`, `ChangeEvent`, `FormEvent`, typed props (TS 21)
- `import type` (R3 21)
- `as const` for tuples (R2 35)
- Reading common errors; checking a project with `npx tsc --noEmit` (TS 22–23)

## React

React is taught with function components in `.tsx` files, created with Vite.

### Setup and startup

- Creating a project: `npm create vite@latest my-app -- --template react-ts`, then `npm install` and `npm run dev` (R1 4)
- Hot Module Replacement (R1 4)
- Startup path: `index.html`, then `main.tsx`, then `App.tsx` (R1 12–15)
- `createRoot()`, `.render()`, `StrictMode`, the `#root` element (R1 13)
- Development-only double run of Effects under `StrictMode` (R2 29)

### Components and JSX

| Topic                 | Features                                                              | Slides          |
| --------------------- | --------------------------------------------------------------------- | --------------- |
| Components            | Function components, capitalized names, composition, component tree   | R1 5–11         |
| Modules               | `export default`, `import`                                            | R1 8            |
| JSX rules             | One root element, Fragments `<>`, closed tags, `className`, `htmlFor` | R2 4–8          |
| Expressions           | `{ }` in content and attributes                                       | R2 9            |
| Conditional rendering | `if` with early return, ternary                                       | R2 11–12        |
| Lists                 | `map()` with stable, unique `key` values                              | R2 13–14        |
| Events                | `onClick`, `onChange`, `onSubmit`; pass the function, do not call it  | R2 15, R3 25–26 |
| Props                 | Typed, read-only, passed from parent to child                         | R1 22, 24       |
| Children              | `children: ReactNode`                                                 | TS 21           |
| Rendering             | Declarative vs. imperative; trigger, render, commit                   | R1 17–20        |

### State and Hooks

- `useState`, setters and re-rendering (R1 23, R2 17–18)
- Updater functions, `setSeconds((prev) => prev + 1)` (R2 26)
- Rules of Hooks: top level only (R2 19)
- Separate state per component; lifting state up to a parent (R2 20–22)
- `useEffect`: setup, cleanup and dependency array (R2 24–27)
- Events vs. Effects (R2 28)
- Timers with `setInterval()` and `clearInterval()` (R2 23–26)
- Prop drilling vs. context: `createContext()`, provider, `useContext()` (R2 31–34)
- Custom Hooks, such as `useToggle` (R2 35–36)

### Routing

- Multi-page vs. single-page apps (R3 6)
- `npm install react-router`; imports come from `"react-router"` (R3 7)
- `BrowserRouter`, `Routes`, `Route` (R3 8)
- `Link` instead of `<a>` for internal pages (R3 9)
- `useNavigate()` for navigation from code (R3 10)
- `useParams()` for dynamic routes such as `/edit/:id` (R3 11)

### Fetching data

- `fetch()` with `.then()` or `await`; `res.json()` (R3 18)
- Fetching inside `useEffect` with an inner async function (R3 19–20)
- Checking `res.ok` and `res.status` (R3 22)
- `loading`, `error` and data states, each rendered separately (R3 22–23)
- Shared types in `src/types.ts` (R3 21)
- Vite proxy that forwards `/api` to the backend, so no CORS setup is needed in development (R3 17)

### Forms

- Controlled inputs with `value` and `onChange` (R3 25)
- Submitting with `onSubmit` and `e.preventDefault()` (R3 26)
- Validation with `trim()` and an error message; `confirm()` dialog (R3 27)
- Async submission: keep the input on failure, reset on success (R3 28)
- Preventing double submission with a `submitting` state and `disabled` (R3 29)
- Select lists and multi-select with `selectedOptions` and `Array.from()` (R3 31–33)

### Styling

- Importing global CSS in `main.tsx`, or a stylesheet in a component (R2 8, R3 35)
- CSS Modules: `Home.module.css`, used as `styles.title` (R3 36)

### Folder layout used in class

| Folder or file    | Holds                  |
| ----------------- | ---------------------- |
| `src/components/` | Components             |
| `src/contexts/`   | Contexts               |
| `src/hooks/`      | Custom Hooks           |
| `src/types.ts`    | Shared types           |
| `src/main.tsx`    | Entry point and routes |
| `vite.config.ts`  | API proxy              |

## Backend

The backend deck teaches Node.js, Express and SQLite as a REST API. The React Router deck shows the same idea with TypeScript, PostgreSQL and Prisma.

### Node.js and npm

- `http.createServer()`, `server.listen()`, `req.method`, `req.url`, `res.statusCode`, `res.setHeader()`, `res.end()` (BE 28–29)
- Running a server with `node server.js` (BE 28)
- `npm init -y`, `npm install`, `node_modules/`, `package.json` (BE 30)
- `devDependencies`, `--save-dev`, `start` and `dev` scripts, nodemon (BE 35)
- Modules: `require()` and `module.exports` (BE 48, 50). `import` appears in one plain JavaScript example (BE 28) and in all TypeScript code. For JavaScript servers, `require` is the class default.

### Express

| Area             | Features                                                                                | Slides        |
| ---------------- | --------------------------------------------------------------------------------------- | ------------- |
| App              | `express()`, `app.listen()`                                                             | BE 31         |
| Routes           | `app.get()`, `app.post()`; route = method + path + handler                              | BE 29, 31, 39 |
| Route parameters | `/users/:id` in the path (Shown); reading it with `req.params` is not shown             | BE 49         |
| Request          | `req.method`, `req.url`, `req.path`, `req.body`                                         | BE 34, 39, 50 |
| Response         | `res.send()`, `res.json()`, `res.status()`                                              | BE 31, 37, 39 |
| Body parsing     | `express.json()`                                                                        | BE 39         |
| Middleware       | `app.use()`, `(req, res, next)`, `next()`, order of execution                           | BE 33         |
| 404 handler      | Catch-all middleware placed last                                                        | BE 31, 34     |
| Error handler    | Four parameters: `(err, req, res, next)`, placed after the routes                       | BE 34         |
| Router           | `express.Router()`, `router.get()`, `router.post()`, `router.use()`, mounting at `/api` | BE 48–49      |
| Route middleware | Several functions chained on one route                                                  | BE 49         |

### REST API design

- API as a contract; endpoint = method + path (BE 37)
- Stateless requests, noun-based URLs, standard methods (BE 38)
- CRUD mapping: POST, GET, PUT or PATCH, DELETE (BE 38)
- JSON requests and responses (BE 37, 39)
- Checking input and returning 400 with a JSON error (BE 39)
- Testing with `curl`, `-X`, `-H` and `-d` (BE 21–24, 40)

### SQLite and SQL

- In-memory data vs. a database file (BE 42)
- better-sqlite3 is synchronous: simple, but slow queries block the event loop (BE 42)
- `new Database()`, `db.exec()`, `db.prepare()`, `.run()`, `.get()`, `.all()`, `lastInsertRowid` (BE 43–45)
- SQL: `CREATE TABLE IF NOT EXISTS`, `INSERT INTO`, `SELECT *`, `WHERE id = ?`, `UPDATE`, `DELETE` (BE 43–44)
- Column rules: `INTEGER`, `TEXT`, `PRIMARY KEY`, `AUTOINCREMENT`, `NOT NULL` (BE 43)
- `?` placeholders to prevent SQL injection (BE 44)

### PostgreSQL and Prisma (Shown)

The slides use these as if they were taught earlier, in the Assignment 2 backend. No deck in this set introduces them.

- `schema.prisma` models with `@id`, `@default(autoincrement())` and `@relation` (R3 15)
- One-to-many relation through a foreign key, `authorId` (R3 15)
- `DATABASE_URL` in a `.env` file (R3 15)
- `npx prisma migrate dev`, `npx prisma generate`, `npx prisma studio` (R3 16)
- `findMany()` with `orderBy` and `include` (R3 16)
- `create()` with nested related records (TS 5)
- Async Express route with `try...catch` and a 500 response (R3 16)

### Project structure

The backend deck splits the server into one job per file (BE 47–50). Its notes say Assignment 1 uses the same layout.

| File                | Job                                                      |
| ------------------- | -------------------------------------------------------- |
| `src/server.js`     | Create the app, register middleware, mount routes, start |
| `src/routes.js`     | Validate input, call the database, respond               |
| `src/database.js`   | Open the database, create tables, run SQL                |
| `src/middleware.js` | Logging, validation, error handling                      |
| `package.json`      | Dependencies and scripts                                 |

With a React front end, the class uses two sibling folders, `backend/` and `frontend/`, each with its own `package.json` (R3 14).

## Not covered

None of the 21 decks shows the items in the last column. The first three rows matter most, because any app that creates, edits or deletes records needs them.

| Topic                          | What the decks have                                                      | What is missing                                                      |
| ------------------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Sending data to the API        | `fetch()` for reading; `updateName()` is a placeholder (R3 28)           | `fetch()` with `method`, `headers` and `body`; `JSON.stringify()`    |
| Reading URL values in Express  | `/users/:id` in a route path (BE 49)                                     | `req.params`, `req.query`                                            |
| Update and delete routes       | PUT, PATCH and DELETE as concepts, with SQL for both (BE 25, 44)         | `app.put()`, `app.patch()`, `app.delete()` examples                  |
| Login                          | Authentication is Named; `authenticateUser` is a placeholder (BE 23, 49) | Sessions, cookies, password hashing, tokens                          |
| Page layout                    | `position` in slide code (JS11)                                          | Flexbox, grid, floats, media queries, viewport tag                   |
| CSS motion                     | jQuery animation (JS11)                                                  | CSS transitions and animations                                       |
| Production setup               | Vite “bundles” for production is Named (R1 3); CORS is Named (R3 17)     | `npm run build`, `express.static()`, CORS setup, deployment          |
| Submitted HTML forms and files | HTML forms and `express.json()`                                          | `express.urlencoded()`, file upload handling on the server           |
| Prisma changes                 | `create()`, `findMany()`                                                 | `findUnique()`, `update()`, `delete()`                               |
| SQL                            | Single-table queries                                                     | Joins, `ORDER BY`, `LIMIT`, `UNIQUE`                                 |
| React                          | `useState`, `useEffect`, `useContext`, custom Hooks                      | `useRef`, `useReducer`, `useMemo`, nested routes, state libraries    |
| Typed Express                  | One route with inferred types (R3 16)                                    | `Request` and `Response` types, `tsconfig.json` settings             |
| Plain DOM                      | `className`, `.style.display`, jQuery class methods                      | `classList`, `element.remove()`                                      |
| JavaScript syntax              | `for`, `for...in`, array methods                                         | `while`, classes, spread `...`, `Promise.all()`                      |
| HTML                           | `<img>`, `required`                                                      | `<video>`, `<audio>`, `<iframe>`, `pattern`; canvas is Named (JS9 9) |
| Tools                          | Git is Named                                                             | Testing frameworks, Tailwind, Postman                                |

## Slide code to correct before reusing

These snippets have errors as printed. The JavaScript decks also use curly quotes, which must be retyped as straight quotes.

| Slide           | Printed                                                     | Use instead                                                          |
| --------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- |
| JS1 42          | `<DOCTYPE html>`                                            | `<!DOCTYPE html>`                                                    |
| JS4 27          | `if (score > 75)&&(score < 95)`                             | `if (score > 75 && score < 95)`                                      |
| JS5 14–18       | `getElementById('one')`                                     | `document.getElementById('one')`, and the same for the other queries |
| JS5 48          | `if (el.hasAttribute('class') {`                            | `if (el.hasAttribute('class')) {`                                    |
| JS6 27          | `el.onblur = checkUsername();`                              | `el.onblur = checkUsername;`                                         |
| JS9 12          | `navigation.geolocation`                                    | `navigator.geolocation`                                              |
| JS9 49          | `$('prizes')`, with the closing `);` missing                | `$('#prizes')`, and end the block with `});`                         |
| JS11 22         | `'accordion-control'`, `.not('animated')`                   | `'.accordion-control'`, `.not(':animated')`                          |
| JS11 31–32      | Links to `#tab1`, panels with id `tab-1`                    | The same id in both places                                           |
| JS11 34, 49, 51 | `var` lines ending in a comma before another `var`          | End each line with a semicolon                                       |
| JS11 51–52      | `$return {`, `$open: function`                              | `return {`, `open: function`                                         |
| JS11 69         | `var request = src;` inside the handler                     | `request = src;`, so the shared variable updates                     |
| JS11 77         | `('.slider').each`                                          | `$('.slider').each`                                                  |
| JS12 45         | `var price`, then `prices.sort`                             | `prices` in both places                                              |
| JS12 46         | The descending table repeats `2 - 1` with different results | `return b - a;` sorts descending                                     |
| JS13 29         | `var i = [0]`                                               | `var i = 0`                                                          |
| JS13 46         | `type="telephone"`                                          | `type="tel"`                                                         |
| JS13 72         | `valiudateType`                                             | `validateType`                                                       |
| JS13 75         | Closing quote missing after `140 chars`                     | Add the closing quote                                                |
| JS13 77         | `valud[field]`, `e.preventDefault;`                         | `valid[field]`, `e.preventDefault();`                                |
| W4 59           | `text-intent`, `text-direction`                             | `text-indent`, `direction`                                           |
| W4 66           | `calc( --fontsize-default / 2 )`                            | `calc(var(--fontsize-default) / 2)`                                  |
| W4 66           | `var(--fontsize-default:)`                                  | `var(--fontsize-default)`                                            |
| W5 34, JS13 56  | `<input type="datetime">`                                   | `<input type="datetime-local">`                                      |
| BE 40           | Port 3008 in the POST command                               | Port 3000                                                            |

The backend deck runs on port 3000, while the Vite proxy example points to 3001 (R3 17). The proxy must match the port your server uses.

## Sources

Three topics are referred to in the slides but have no deck in this set. If they were taught in class, their decks would extend this list:

- JavaScript chapters 7 and 8, between javascript-c06 and javascript-c09
- PostgreSQL and Prisma, used by the Assignment 2 backend (R3 4, 15)
- CSS layout, which the CSS deck places in chapter 7 of the textbook (W4 61)

The `.ppt` and `.pptx` versions of javascript-c11 have the same text, as do those of javascript-c12, so each is counted once.

| Code | Presentation                       | Topic                                   | Slides |
| ---- | ---------------------------------- | --------------------------------------- | ------ |
| BE   | Backend\_Development\_Fundamentals | Async JavaScript, Express, REST, SQLite | 51     |
| TS   | TypeScript\_Introduction           | TypeScript                              | 24     |
| R1   | React\_Fundamentals                | Components, JSX, props, state           | 25     |
| R2   | React\_Hooks\_\_Dynamic\_UI        | JSX rules, dynamic UI, Hooks            | 37     |
| R3   | React\_Router\_\_Data\_\_Forms     | Routing, fetching, forms, styling       | 37     |
| W1   | ConnollyHoar\_3rdEd\_Chapter\_1    | Introduction to web development         | 31     |
| W2   | ConnollyHoar\_3rdEd\_Chapter\_2    | How the web works                       | 49     |
| W3   | ConnollyHoar\_3rdEd\_Chapter\_3    | HTML introduction                       | 45     |
| W4   | ConnollyHoar\_3rdEd\_Chapter\_4    | CSS selectors and basic styling         | 68     |
| W5   | ConnollyHoar\_3rdEd\_Chapter\_5    | HTML tables and forms                   | 50     |
| JS1  | javascript-c01                     | The ABC of programming                  | 80     |
| JS2  | javascript-c02                     | Basic JavaScript instructions           | 63     |
| JS3  | javascript-c03                     | Functions, methods and objects          | 62     |
| JS4  | javascript-c04                     | Decisions and loops                     | 69     |
| JS5  | javascript-c05                     | Document Object Model                   | 49     |
| JS6  | javascript-c06                     | Events                                  | 56     |
| JS9  | javascript-c09                     | APIs                                    | 63     |
| JS10 | javascript-c10                     | Error handling and debugging            | 65     |
| JS11 | javascript-c11                     | Content panels                          | 87     |
| JS12 | javascript-c12                     | Filtering, searching and sorting        | 61     |
| JS13 | javascript-c13                     | Form enhancement and validation         | 78     |
