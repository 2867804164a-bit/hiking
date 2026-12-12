;(function (sax) {
  // wrapper for non-node envs
  sax.parser = function (strict, opt) {
    return new SAXParser(strict, opt)
  }
  sax.SAXParser = SAXParser
  sax.SAXStream = SAXStream
  sax.createStream = createStream

  // When we pass the MAX_BUFFER_LENGTH position, start checking for buffer overruns.
  // When we check, schedule the next check for MAX_BUFFER_LENGTH - (max(buffer lengths)),
  // since that's the earliest that a buffer overrun could occur.  This way, checks are
  // as rare as required, but as often as necessary to ensure never crossing this bound.
  // Furthermore, buffers are only tested at most once per write(), so passing a very
  // large string into write() might have undesirable effects, but this is manageable by
  // the caller, so it is assumed to be safe.  Thus, a call to write() may, in the extreme
  // edge case, result in creating at most one complete copy of the string passed in.
  // Set to Infinity to have unlimited buffers.
  sax.MAX_BUFFER_LENGTH = 64 * 1024

  var buffers = [
    'comment',
    'sgmlDecl',
    'textNode',
    'tagName',
    'doctype',
    'procInstName',
    'procInstBody',
    'entity',
    'attribName',
    'attribValue',
    'cdata',
    'script',
  ]

  sax.EVENTS = [
    'text',
    'processinginstruction',
    'sgmldeclaration',
    'doctype',
    'comment',
    'opentagstart',
    'attribute',
    'opentag',
    'closetag',
    'opencdata',
    'cdata',
    'closecdata',
    'error',
    'end',
    'ready',
    'script',
    'opennamespace',
    'closenamespace',
  ]

  function SAXParser(strict, opt) {
    if (!(this instanceof SAXParser)) {
      return new SAXParser(strict, opt)
    }

    var parser = this
    clearBuffers(parser)
    parser.q = parser.c = ''
    parser.bufferCheckPosition = sax.MAX_BUFFER_LENGTH
    parser.encoding = null;
    parser.opt = opt || {}
    parser.opt.lowercase = parser.opt.lowercase || parser.opt.lowercasetags
    parser.looseCase = parser.opt.lowercase ? 'toLowerCase' : 'toUpperCase'
    parser.opt.maxEntityCount = parser.opt.maxEntityCount || 512
    parser.opt.maxEntityDepth = parser.opt.maxEntityDepth || 4
    parser.entityCount = parser.entityDepth = 0
    parser.tags = []
    parser.closed = parser.closedRoot = parser.sawRoot = false
    parser.tag = parser.error = null
    parser.strict = !!strict
    parser.noscript = !!(strict || parser.opt.noscript)
    parser.state = S.BEGIN
    parser.strictEntities = parser.opt.strictEntities
    parser.ENTITIES =
      parser.strictEntities ?
        Object.create(sax.XML_ENTITIES)
      : Object.create(sax.ENTITIES)
    parser.attribList = []

    // namespaces form a prototype chain.
    // it always points at the current tag,
    // which protos to its parent tag.
    if (parser.opt.xmlns) {
      parser.ns = Object.create(rootNS)
    }

    // disallow unquoted attribute values if not otherwise configured
    // and strict mode is true
    if (parser.opt.unquotedAttributeValues === undefined) {
      parser.opt.unquotedAttributeValues = !strict
    }

    // mostly just for error reporting
    parser.trackPosition = parser.opt.position !== false
    if (parser.trackPosition) {
      parser.position = parser.line = parser.column = 0
    }
    emit(parser, 'onready')
  }

  if (!Object.create) {
    Object.create = function (o) {
      function F() {}
      F.prototype = o
      var newf = new F()
      return newf
    }
  }

  if (!Object.keys) {
    Object.keys = function (o) {
      var a = []
      for (var i in o) if (o.hasOwnProperty(i)) a.push(i)
      return a
    }
  }

  function checkBufferLength(parser) {
    var maxAllowed = Math.max(sax.MAX_BUFFER_LENGTH, 10)
    var maxActual = 0
    for (var i = 0, l = buffers.length; i < l; i++) {
      var len = parser[buffers[i]].length
      if (len > maxAllowed) {
        // Text/cdata nodes can get big, and since they're buffered,
        // we can get here under normal conditions.
        // Avoid issues by emitting the text node now,
        // so at least it won't get any bigger.
        switch (buffers[i]) {
          case 'textNode':
            closeText(parser)
            break

          case 'cdata':
            emitNode(parser, 'oncdata', parser.cdata)
            parser.cdata = ''
            break

          case 'script':
            emitNode(parser, 'onscript', parser.script)
            parser.script = ''
            break

          default:
            error(parser, 'Max buffer length exceeded: ' + buffers[i])
        }
      }
      maxActual = Math.max(maxActual, len)
    }
    // schedule the next check for the earliest possible buffer overrun.
    var m = sax.MAX_BUFFER_LENGTH - maxActual
    parser.bufferCheckPosition = m + parser.position
  }

  function clearBuffers(parser) {
    for (var i = 0, l = buffers.length; i < l; i++) {
      parser[buffers[i]] = ''
    }
  }

  function flushBuffers(parser) {
    closeText(parser)
    if (parser.cdata !== '') {
      emitNode(parser, 'oncdata', parser.cdata)
      parser.cdata = ''
    }
    if (parser.script !== '') {
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }
  }

  SAXParser.prototype = {
    end: function () {
      end(this)
    },
    write: write,
    resume: function () {
      this.error = null
      return this
    },
    close: function () {
      return this.write(null)
    },
    flush: function () {
      flushBuffers(this)
    },
  }

  var Stream
  try {
    Stream = require('stream').Stream
  } catch (ex) {
    Stream = function () {}
  }
  if (!Stream) Stream = function () {}

  var streamWraps = sax.EVENTS.filter(function (ev) {
    return ev !== 'error' && ev !== 'end'
  })

  function createStream(strict, opt) {
    return new SAXStream(strict, opt)
  }

  function determineBufferEncoding(data, isEnd) {
    // BOM-based detection is the most reliable signal when present.
    if (data.length >= 2) {
      if (data[0] === 0xff && data[1] === 0xfe) {
        return 'utf-16le'
      }

      if (data[0] === 0xfe && data[1] === 0xff) {
        return 'utf-16be'
      }
    }

    if (data.length >= 3 && data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) {
      return 'utf8'
    }

    if (data.length >= 4) {
      // XML documents without a BOM still start with "<?xml", which is enough
      // to distinguish UTF-16LE/BE from UTF-8 by looking at the zero bytes.
      if (data[0] === 0x3c && data[1] === 0x00 && data[2] === 0x3f && data[3] === 0x00) {
        return 'utf-16le'
      }

      if (data[0] === 0x00 && data[1] === 0x3c && data[2] === 0x00 && data[3] === 0x3f) {
        return 'utf-16be'
      }

      return 'utf8'
    }

    return isEnd ? 'utf8' : null
  }

  function SAXStream(strict, opt) {
    if (!(this instanceof SAXStream)) {
      return new SAXStream(strict, opt)
    }

    Stream.apply(this)

    this._parser = new SAXParser(strict, opt)
    this.writable = true
    this.readable = true

    var me = this

    this._parser.onend = function () {
      me.emit('end')
    }

    this._parser.onerror = function (er) {
      me.emit('error', er)

      // if didn't throw, then means error was handled.
      // go ahead and clear error, so we can write again.
      me._parser.error = null
    }

    this._decoder = null
    this._decoderBuffer = null
    streamWraps.forEach(function (ev) {
      Object.defineProperty(me, 'on' + ev, {
        get: function () {
          return me._parser['on' + ev]
        },
        set: function (h) {
          if (!h) {
            me.removeAllListeners(ev)
            me._parser['on' + ev] = h
            return h
          }
          me.on(ev, h)
        },
        enumerable: true,
        configurable: false,
      })
    })
  }

  SAXStream.prototype = Object.create(Stream.prototype, {
    constructor: {
      value: SAXStream,
    },
  })

  SAXStream.prototype._decodeBuffer = function (data, isEnd) {
    if (this._decoderBuffer) {
      // Keep incomplete leading bytes until we have enough data to infer the
      // stream encoding, then decode the buffered prefix together with the next chunk.
      data = Buffer.concat([this._decoderBuffer, data])
      this._decoderBuffer = null
    }

    if (!this._decoder) {
      var encoding = determineBufferEncoding(data, isEnd)
      if (!encoding) {
        // A very short first chunk may not contain enough bytes to detect the
        // encoding yet, so defer decoding until the next write/end call.
        this._decoderBuffer = data
        return ''
      }

      // Store the detected transport encoding so strict mode can compare it
      // with the optional encoding declared in the XML prolog later on.
      this._parser.encoding = encoding
      this._decoder = new TextDecoder(encoding)
    }

    return this._decoder.decode(data, { stream: !isEnd })
  }

  SAXStream.prototype.write = function (data) {
    if (
      typeof Buffer === 'function' &&
      typeof Buffer.isBuffer === 'function' &&
      Buffer.isBuffer(data)
    ) {
      data = this._decodeBuffer(data, false)
    } else if (this._decoderBuffer) {
      // Flush any buffered binary prefix before handling a string chunk.
      // This only matters if the caller mixes Buffer and string writes (used in test).
      var remaining = this._decodeBuffer(Buffer.alloc(0), true)
      if (remaining) {
        this._parser.write(remaining)
        this.emit('data', remaining)
      }
    }

    this._parser.write(data.toString())
    this.emit('data', data)
    return true
  }

  SAXStream.prototype.end = function (chunk) {
    if (chunk && chunk.length) {
      this.write(chunk)
    }
    // Flush any remaining decoded data from the TextDecoder
    if (this._decoderBuffer) {
      var finalChunk = this._decodeBuffer(Buffer.alloc(0), true)
      if (finalChunk) {
        this._parser.write(finalChunk)
        this.emit('data', finalChunk)
      }
    } else if (this._decoder) {
      var remaining = this._decoder.decode()
      if (remaining) {
        this._parser.write(remaining)
        this.emit('data', remaining)
      }
    }
    this._parser.end()
    return true
  }

  SAXStream.prototype.on = function (ev, handler) {
    var me = this
    if (!me._parser['on' + ev] && streamWraps.indexOf(ev) !== -1) {
      me._parser['on' + ev] = function () {
        var args =
          arguments.length === 1 ?
            [arguments[0]]
          : Array.apply(null, arguments)
        args.splice(0, 0, ev)
        me.emit.apply(me, args)
      }
    }

    return Stream.prototype.on.call(me, ev, handler)
  }

  // this really needs to be replaced with character classes.
  // XML allows all manner of ridiculous numbers and digits.
  var CDATAre = /^\[CDATA\[$/i
  var DOCTYPEre = /^DOCTYPE$/i
  var XML_NAMESPACE = 'http://www.w3.org/XML/1998/namespace'
  var XMLNS_NAMESPACE = 'http://www.w3.org/2000/xmlns/'
  var rootNS = { xml: XML_NAMESPACE, xmlns: XMLNS_NAMESPACE }

  // http://www.w3.org/TR/REC-xml/#NT-NameStartChar
  // This implementation works on strings, a single character at a time
  // as such, it cannot ever support astral-plane characters (10000-EFFFF)
  // without a significant breaking change to either this  parser, or the
  // JavaScript language.  Implementation of an emoji-capable xml parser
  // is left as an exercise for the reader.
  var nameStart =
    /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/

  var nameBody =
    /[:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  var entityStart =
    /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD]/
  var entityBody =
    /[#:_A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u00B7\u0300-\u036F\u203F-\u2040.\d-]/

  function isWhitespace(c) {
    return c === ' ' || c === '\n' || c === '\r' || c === '\t'
  }

  function isQuote(c) {
    return c === '"' || c === "'"
  }

  function isAttribEnd(c) {
    return c === '>' || isWhitespace(c)
  }

  function isMatch(regex, c) {
    return regex.test(c)
  }

  function notMatch(regex, c) {
    return !isMatch(regex, c)
  }

  var S = 0
  sax.STATE = {
    BEGIN: S++, // leading byte order mark or whitespace
    BEGIN_WHITESPACE: S++, // leading whitespace
    TEXT: S++, // general stuff
    TEXT_ENTITY: S++, // &amp and such.
    OPEN_WAKA: S++, // <
    SGML_DECL: S++, // <!BLARG
    SGML_DECL_QUOTED: S++, // <!BLARG foo "bar
    DOCTYPE: S++, // <!DOCTYPE
    DOCTYPE_QUOTED: S++, // <!DOCTYPE "//blah
    DOCTYPE_DTD: S++, // <!DOCTYPE "//blah" [ ...
    DOCTYPE_DTD_QUOTED: S++, // <!DOCTYPE "//blah" [ "foo
    COMMENT_STARTING: S++, // <!-
    COMMENT: S++, // <!--
    COMMENT_ENDING: S++, // <!-- blah -
    COMMENT_ENDED: S++, // <!-- blah --
    CDATA: S++, // <![CDATA[ something
    CDATA_ENDING: S++, // ]
    CDATA_ENDING_2: S++, // ]]
    PROC_INST: S++, // <?hi
    PROC_INST_BODY: S++, // <?hi there
    PROC_INST_ENDING: S++, // <?hi "there" ?
    OPEN_TAG: S++, // <strong
    OPEN_TAG_SLASH: S++, // <strong /
    ATTRIB: S++, // <a
    ATTRIB_NAME: S++, // <a foo
    ATTRIB_NAME_SAW_WHITE: S++, // <a foo _
    ATTRIB_VALUE: S++, // <a foo=
    ATTRIB_VALUE_QUOTED: S++, // <a foo="bar
    ATTRIB_VALUE_CLOSED: S++, // <a foo="bar"
    ATTRIB_VALUE_UNQUOTED: S++, // <a foo=bar
    ATTRIB_VALUE_ENTITY_Q: S++, // <foo bar="&quot;"
    ATTRIB_VALUE_ENTITY_U: S++, // <foo bar=&quot
    CLOSE_TAG: S++, // </a
    CLOSE_TAG_SAW_WHITE: S++, // </a   >
    SCRIPT: S++, // <script> ...
    SCRIPT_ENDING: S++, // <script> ... <
  }

  sax.XML_ENTITIES = Object.assign(Object.create(null), {
    amp: '&',
    gt: '>',
    lt: '<',
    quot: '"',
    apos: "'",
  })

  sax.ENTITIES = Object.assign(Object.create(null), {
    amp: '&',
    gt: '>',
    lt: '<',
    quot: '"',
    apos: "'",
    AElig: 198,
    Aacute: 193,
    Acirc: 194,
    Agrave: 192,
    Aring: 197,
    Atilde: 195,
    Auml: 196,
    Ccedil: 199,
    ETH: 208,
    Eacute: 201,
    Ecirc: 202,
    Egrave: 200,
    Euml: 203,
    Iacute: 205,
    Icirc: 206,
    Igrave: 204,
    Iuml: 207,
    Ntilde: 209,
    Oacute: 211,
    Ocirc: 212,
    Ograve: 210,
    Oslash: 216,
    Otilde: 213,
    Ouml: 214,
    THORN: 222,
    Uacute: 218,
    Ucirc: 219,
    Ugrave: 217,
    Uuml: 220,
    Yacute: 221,
    aacute: 225,
    acirc: 226,
    aelig: 230,
    agrave: 224,
    aring: 229,
    atilde: 227,
    auml: 228,
    ccedil: 231,
    eacute: 233,
    ecirc: 234,
    egrave: 232,
    eth: 240,
    euml: 235,
    iacute: 237,
    icirc: 238,
    igrave: 236,
    iuml: 239,
    ntilde: 241,
    oacute: 243,
    ocirc: 244,
    ograve: 242,
    oslash: 248,
    otilde: 245,
    ouml: 246,
    szlig: 223,
    thorn: 254,
    uacute: 250,
    ucirc: 251,
    ugrave: 249,
    uuml: 252,
    yacute: 253,
    yuml: 255,
    copy: 169,
    reg: 174,
    nbsp: 160,
    iexcl: 161,
    cent: 162,
    pound: 163,
    curren: 164,
    yen: 165,
    brvbar: 166,
    sect: 167,
    uml: 168,
    ordf: 170,
    laquo: 171,
    not: 172,
    shy: 173,
    macr: 175,
    deg: 176,
    plusmn: 177,
    sup1: 185,
    sup2: 178,
    sup3: 179,
    acute: 180,
    micro: 181,
    para: 182,
    middot: 183,
    cedil: 184,
    ordm: 186,
    raquo: 187,
    frac14: 188,
    frac12: 189,
    frac34: 190,
    iquest: 191,
    times: 215,
    divide: 247,
    OElig: 338,
    oelig: 339,
    Scaron: 352,
    scaron: 353,
    Yuml: 376,
    fnof: 402,
    circ: 710,
    tilde: 732,
    Alpha: 913,
    Beta: 914,
    Gamma: 915,
    Delta: 916,
    Epsilon: 917,
    Zeta: 918,
    Eta: 919,
    Theta: 920,
    Iota: 921,
    Kappa: 922,
    Lambda: 923,
    Mu: 924,
    Nu: 925,
    Xi: 926,
    Omicron: 927,
    Pi: 928,
    Rho: 929,
    Sigma: 931,
    Tau: 932,
    Upsilon: 933,
    Phi: 934,
    Chi: 935,
    Psi: 936,
    Omega: 937,
    alpha: 945,
    beta: 946,
    gamma: 947,
    delta: 948,
    epsilon: 949,
    zeta: 950,
    eta: 951,
    theta: 952,
    iota: 953,
    kappa: 954,
    lambda: 955,
    mu: 956,
    nu: 957,
    xi: 958,
    omicron: 959,
    pi: 960,
    rho: 961,
    sigmaf: 962,
    sigma: 963,
    tau: 964,
    upsilon: 965,
    phi: 966,
    chi: 967,
    psi: 968,
    omega: 969,
    thetasym: 977,
    upsih: 978,
    piv: 982,
    ensp: 8194,
    emsp: 8195,
    thinsp: 8201,
    zwnj: 8204,
    zwj: 8205,
    lrm: 8206,
    rlm: 8207,
    ndash: 8211,
    mdash: 8212,
    lsquo: 8216,
    rsquo: 8217,
    sbquo: 8218,
    ldquo: 8220,
    rdquo: 8221,
    bdquo: 8222,
    dagger: 8224,
    Dagger: 8225,
    bull: 8226,
    hellip: 8230,
    permil: 8240,
    prime: 8242,
    Prime: 8243,
    lsaquo: 8249,
    rsaquo: 8250,
    oline: 8254,
    frasl: 8260,
    euro: 8364,
    image: 8465,
    weierp: 8472,
    real: 8476,
    trade: 8482,
    alefsym: 8501,
    larr: 8592,
    uarr: 8593,
    rarr: 8594,
    darr: 8595,
    harr: 8596,
    crarr: 8629,
    lArr: 8656,
    uArr: 8657,
    rArr: 8658,
    dArr: 8659,
    hArr: 8660,
    forall: 8704,
    part: 8706,
    exist: 8707,
    empty: 8709,
    nabla: 8711,
    isin: 8712,
    notin: 8713,
    ni: 8715,
    prod: 8719,
    sum: 8721,
    minus: 8722,
    lowast: 8727,
    radic: 8730,
    prop: 8733,
    infin: 8734,
    ang: 8736,
    and: 8743,
    or: 8744,
    cap: 8745,
    cup: 8746,
    int: 8747,
    there4: 8756,
    sim: 8764,
    cong: 8773,
    asymp: 8776,
    ne: 8800,
    equiv: 8801,
    le: 8804,
    ge: 8805,
    sub: 8834,
    sup: 8835,
    nsub: 8836,
    sube: 8838,
    supe: 8839,
    oplus: 8853,
    otimes: 8855,
    perp: 8869,
    sdot: 8901,
    lceil: 8968,
    rceil: 8969,
    lfloor: 8970,
    rfloor: 8971,
    lang: 9001,
    rang: 9002,
    loz: 9674,
    spades: 9824,
    clubs: 9827,
    hearts: 9829,
    diams: 9830,
  })

  Object.keys(sax.ENTITIES).forEach(function (key) {
    var e = sax.ENTITIES[key]
    var s = typeof e === 'number' ? String.fromCharCode(e) : e
    sax.ENTITIES[key] = s
  })

  for (var s in sax.STATE) {
    sax.STATE[sax.STATE[s]] = s
  }

  // shorthand
  S = sax.STATE

  function emit(parser, event, data) {
    parser[event] && parser[event](data)
  }

  function getDeclaredEncoding(body) {
    var match = body && body.match(/(?:^|\s)encoding\s*=\s*(['"])([^'"]+)\1/i)
    return match ? match[2] : null
  }

  function normalizeEncodingName(encoding) {
    if (!encoding) {
      return null
    }

    return encoding.toLowerCase().replace(/[^a-z0-9]/g, '')
  }

  function encodingsMatch(detectedEncoding, declaredEncoding) {
    const detected = normalizeEncodingName(detectedEncoding)
    const declared = normalizeEncodingName(declaredEncoding)

    if (!detected || !declared) {
      return true
    }

    if (declared === 'utf16') {
      return detected === 'utf16le' || detected === 'utf16be'
    }

    return detected === declared
  }

  function validateXmlDeclarationEncoding(parser, data) {
    if (
      !parser.strict ||
      !parser.encoding ||
      !data ||
      data.name !== 'xml'
    ) {
      return
    }

    var declaredEncoding = getDeclaredEncoding(data.body)
    if (
      declaredEncoding &&
      !encodingsMatch(parser.encoding, declaredEncoding)
    ) {
      strictFail(
        parser,
        'XML declaration encoding ' +
          declaredEncoding +
          ' does not match detected stream encoding ' +
          parser.encoding.toUpperCase()
      )
    }
  }

  function emitNode(parser, nodeType, data) {
    if (parser.textNode) closeText(parser)
    emit(parser, nodeType, data)
  }

  function closeText(parser) {
    parser.textNode = textopts(parser.opt, parser.textNode)
    if (parser.textNode) emit(parser, 'ontext', parser.textNode)
    parser.textNode = ''
  }

  function textopts(opt, text) {
    if (opt.trim) text = text.trim()
    if (opt.normalize) text = text.replace(/\s+/g, ' ')
    return text
  }

  function error(parser, er) {
    closeText(parser)
    if (parser.trackPosition) {
      er +=
        '\nLine: ' +
        parser.line +
        '\nColumn: ' +
        parser.column +
        '\nChar: ' +
        parser.c
    }
    er = new Error(er)
    parser.error = er
    emit(parser, 'onerror', er)
    return parser
  }

  function end(parser) {
    if (parser.sawRoot && !parser.closedRoot)
      strictFail(parser, 'Unclosed root tag')
    if (
      parser.state !== S.BEGIN &&
      parser.state !== S.BEGIN_WHITESPACE &&
      parser.state !== S.TEXT
    ) {
      error(parser, 'Unexpected end')
    }
    closeText(parser)
    parser.c = ''
    parser.closed = true
    emit(parser, 'onend')
    SAXParser.call(parser, parser.strict, parser.opt)
    return parser
  }

  function strictFail(parser, message) {
    if (typeof parser !== 'object' || !(parser instanceof SAXParser)) {
      throw new Error('bad call to strictFail')
    }
    if (parser.strict) {
      error(parser, message)
    }
  }

  function newTag(parser) {
    if (!parser.strict) parser.tagName = parser.tagName[parser.looseCase]()
    var parent = parser.tags[parser.tags.length - 1] || parser
    var tag = (parser.tag = { name: parser.tagName, attributes: {} })

    // will be overridden if tag contails an xmlns="foo" or xmlns:foo="bar"
    if (parser.opt.xmlns) {
      tag.ns = parent.ns
    }
    parser.attribList.length = 0
    emitNode(parser, 'onopentagstart', tag)
  }

  function qname(name, attribute) {
    var i = name.indexOf(':')
    var qualName = i < 0 ? ['', name] : name.split(':')
    var prefix = qualName[0]
    var local = qualName[1]

    // <x "xmlns"="http://foo">
    if (attribute && name === 'xmlns') {
      prefix = 'xmlns'
      local = ''
    }

    return { prefix: prefix, local: local }
  }

  function attrib(parser) {
    if (!parser.strict) {
      parser.attribName = parser.attribName[parser.looseCase]()
    }

    if (
      parser.attribList.indexOf(parser.attribName) !== -1 ||
      parser.tag.attributes.hasOwnProperty(parser.attribName)
    ) {
      parser.attribName = parser.attribValue = ''
      return
    }

    if (parser.opt.xmlns) {
      var qn = qname(parser.attribName, true)
      var prefix = qn.prefix
      var local = qn.local

      if (prefix === 'xmlns') {
        // namespace binding attribute. push the binding into scope
        if (local === 'xml' && parser.attribValue !== XML_NAMESPACE) {
          strictFail(
            parser,
            'xml: prefix must be bound to ' +
              XML_NAMESPACE +
              '\n' +
              'Actual: ' +
              parser.attribValue
          )
        } else if (
          local === 'xmlns' &&
          parser.attribValue !== XMLNS_NAMESPACE
        ) {
          strictFail(
            parser,
            'xmlns: prefix must be bound to ' +
              XMLNS_NAMESPACE +
              '\n' +
              'Actual: ' +
              parser.attribValue
          )
        } else {
          var tag = parser.tag
          var parent = parser.tags[parser.tags.length - 1] || parser
          if (tag.ns === parent.ns) {
            tag.ns = Object.create(parent.ns)
          }
          tag.ns[local] = parser.attribValue
        }
      }

      // defer onattribute events until all attributes have been seen
      // so any new bindings can take effect. preserve attribute order
      // so deferred events can be emitted in document order
      parser.attribList.push([parser.attribName, parser.attribValue])
    } else {
      // in non-xmlns mode, we can emit the event right away
      parser.tag.attributes[parser.attribName] = parser.attribValue
      emitNode(parser, 'onattribute', {
        name: parser.attribName,
        value: parser.attribValue,
      })
    }

    parser.attribName = parser.attribValue = ''
  }

  function openTag(parser, selfClosing) {
    if (parser.opt.xmlns) {
      // emit namespace binding events
      var tag = parser.tag

      // add namespace info to tag
      var qn = qname(parser.tagName)
      tag.prefix = qn.prefix
      tag.local = qn.local
      tag.uri = tag.ns[qn.prefix] || ''

      if (tag.prefix && !tag.uri) {
        strictFail(
          parser,
          'Unbound namespace prefix: ' + JSON.stringify(parser.tagName)
        )
        tag.uri = qn.prefix
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (tag.ns && parent.ns !== tag.ns) {
        Object.keys(tag.ns).forEach(function (p) {
          emitNode(parser, 'onopennamespace', {
            prefix: p,
            uri: tag.ns[p],
          })
        })
      }

      // handle deferred onattribute events
      // Note: do not apply default ns to attributes:
      //   http://www.w3.org/TR/REC-xml-names/#defaulting
      for (var i = 0, l = parser.attribList.length; i < l; i++) {
        var nv = parser.attribList[i]
        var name = nv[0]
        var value = nv[1]
        var qualName = qname(name, true)
        var prefix = qualName.prefix
        var local = qualName.local
        var uri = prefix === '' ? '' : tag.ns[prefix] || ''
        var a = {
          name: name,
          value: value,
          prefix: prefix,
          local: local,
          uri: uri,
        }

        // if there's any attributes with an undefined namespace,
        // then fail on them now.
        if (prefix && prefix !== 'xmlns' && !uri) {
          strictFail(
            parser,
            'Unbound namespace prefix: ' + JSON.stringify(prefix)
          )
          a.uri = prefix
        }
        parser.tag.attributes[name] = a
        emitNode(parser, 'onattribute', a)
      }
      parser.attribList.length = 0
    }

    parser.tag.isSelfClosing = !!selfClosing

    // process the tag
    parser.sawRoot = true
    parser.tags.push(parser.tag)
    emitNode(parser, 'onopentag', parser.tag)
    if (!selfClosing) {
      // special case for <script> in non-strict mode.
      if (!parser.noscript && parser.tagName.toLowerCase() === 'script') {
        parser.state = S.SCRIPT
      } else {
        parser.state = S.TEXT
      }
      parser.tag = null
      parser.tagName = ''
    }
    parser.attribName = parser.attribValue = ''
    parser.attribList.length = 0
  }

  function closeTag(parser) {
    if (!parser.tagName) {
      strictFail(parser, 'Weird empty close tag.')
      parser.textNode += '</>'
      parser.state = S.TEXT
      return
    }

    if (parser.script) {
      if (parser.tagName !== 'script') {
        parser.script += '</' + parser.tagName + '>'
        parser.tagName = ''
        parser.state = S.SCRIPT
        return
      }
      emitNode(parser, 'onscript', parser.script)
      parser.script = ''
    }

    // first make sure that the closing tag actually exists.
    // <a><b></c></b></a> will close everything, otherwise.
    var t = parser.tags.length
    var tagName = parser.tagName
    if (!parser.strict) {
      tagName = tagName[parser.looseCase]()
    }
    var closeTo = tagName
    while (t--) {
      var close = parser.tags[t]
      if (close.name !== closeTo) {
        // fail the first time in strict mode
        strictFail(parser, 'Unexpected close tag')
      } else {
        break
      }
    }

    // didn't find it.  we already failed for strict, so just abort.
    if (t < 0) {
      strictFail(parser, 'Unmatched closing tag: ' + parser.tagName)
      parser.textNode += '</' + parser.tagName + '>'
      parser.state = S.TEXT
      return
    }
    parser.tagName = tagName
    var s = parser.tags.length
    while (s-- > t) {
      var tag = (parser.tag = parser.tags.pop())
      parser.tagName = parser.tag.name
      emitNode(parser, 'onclosetag', parser.tagName)

      var x = {}
      for (var i in tag.ns) {
        x[i] = tag.ns[i]
      }

      var parent = parser.tags[parser.tags.length - 1] || parser
      if (parser.opt.xmlns && tag.ns !== parent.ns) {
        // remove namespace bindings introduced by tag
        Object.keys(tag.ns).forEach(function (p) {
          var n = tag.ns[p]
          emitNode(parser, 'onclosenamespace', { prefix: p, uri: n })
        })
      }
    }
    if (t === 0) parser.closedRoot = true
    parser.tagName = parser.attribValue = parser.attribName = ''
    parser.attribList.length = 0
    parser.state = S.TEXT
  }

  function parseEntity(parser) {
    var entity = parser.entity
    var entityLC = entity.toLowerCase()
    var num
    var numStr = ''

    if (parser.ENTITIES[entity]) {
      return parser.ENTITIES[entity]
    }
    if (parser.ENTITIES[entityLC]) {
      return parser.ENTITIES[entityLC]
    }
    entity = entityLC
    if (entity.charAt(0) === '#') {
      if (entity.charAt(1) === 'x') {
        entity = entity.slice(2)
        num = parseInt(entity, 16)
        numStr = num.toString(16)
      } else {
        entity = entity.slice(1)
        num = parseInt(entity, 10)
        numStr = num.toString(10)
      }
    }
    entity = entity.replace(/^0+/, '')
    if (
      isNaN(num) ||
      numStr.toLowerCase() !== entity ||
      num < 0 ||
      num > 0x10ffff ||
      !isXmlChar(num)
    ) {
      strictFail(parser, 'Invalid character entity')
      return '&' + parser.entity + ';'
    }

    return String.fromCodePoint(num)
  }

  // Returns true if `num` is a code point that matches the XML `Char`
  // production, false otherwise. Character references that resolve to a
  // character outside this range (e.g. surrogates or restricted control
  // characters) are not well-formed.
  // https://www.w3.org/TR/REC-xml/#NT-Char
  // https://www.w3.org/TR/REC-xml/#wf-Legalchar
  function isXmlChar(num) {
    return (
      num === 0x9 ||
      num === 0xa ||
      num === 0xd ||
      (num >= 0x20 && num <= 0xd7ff) ||
      (num >= 0xe000 && num <= 0xfffd) ||
      (num >= 0x10000 && num <= 0x10ffff)
    )
  }

  function beginWhiteSpace(parser, c) {
    if (c === '<') {
      parser.state = S.OPEN_WAKA
      parser.startTagPosition = parser.position
    } else if (!isWhitespace(c)) {
      // have to process this as a text node.
      // weird, but happens.
      strictFail(parser, 'Non-whitespace before first tag.')
      parser.textNode = c
      parser.state = S.TEXT
    }
  }

  function charAt(chunk, i) {
    var result = ''
    if (i < chunk.length) {
      result = chunk.charAt(i)
    }
    return result
  }

  function write(chunk) {
    var parser = this
    if (this.error) {
      throw this.error
    }
    if (parser.closed) {
      return error(
        parser,
        'Cannot write after close. Assign an onready handler.'
      )
    }
    if (chunk === null) {
      return end(parser)
    }
    if (typeof chunk === 'object') {
      chunk = chunk.toString()
    }
    var i = 0
    var c = ''
    while (true) {
      c = charAt(chunk, i++)
      parser.c = c

      if (!c) {
        break
      }

      if (parser.trackPosition) {
        parser.position++
        if (c === '\n') {
          parser.line++
          parser.column = 0
        } else {
          parser.column++
        }
      }

      switch (parser.state) {
        case S.BEGIN:
          parser.state = S.BEGIN_WHITESPACE
          if (c === '\uFEFF') {
            continue
          }
          beginWhiteSpace(parser, c)
          continue

        case S.BEGIN_WHITESPACE:
          beginWhiteSpace(parser, c)
          continue

        case S.TEXT:
          if (parser.sawRoot && !parser.closedRoot) {
            var starti = i - 1
            while (c && c !== '<' && c !== '&') {
              c = charAt(chunk, i++)
              if (c && parser.trackPosition) {
                parser.position++
                if (c === '\n') {
                  parser.line++
                  parser.column = 0
                } else {
                  parser.column++
                }
              }
            }
            parser.textNode += chunk.substring(starti, i - 1)
          }
          if (
            c === '<' &&
            !(parser.sawRoot && parser.closedRoot && !parser.strict)
          ) {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else {
            if (
              !isWhitespace(c) &&
              (!parser.sawRoot || parser.closedRoot)
            ) {
              strictFail(parser, 'Text data outside of root node.')
            }
            if (c === '&') {
              parser.state = S.TEXT_ENTITY
            } else {
              parser.textNode += c
            }
          }
          continue

        case S.SCRIPT:
          // only non-strict
          if (c === '<') {
            parser.state = S.SCRIPT_ENDING
          } else {
            parser.script += c
          }
          continue

        case S.SCRIPT_ENDING:
          if (c === '/') {
            parser.state = S.CLOSE_TAG
          } else {
            parser.script += '<' + c
            parser.state = S.SCRIPT
          }
          continue

        case S.OPEN_WAKA:
          // either a /, ?, !, or text is coming next.
          if (c === '!') {
            parser.state = S.SGML_DECL
            parser.sgmlDecl = ''
          } else if (isWhitespace(c)) {
            // wait for it...
          } else if (isMatch(nameStart, c)) {
            parser.state = S.OPEN_TAG
            parser.tagName = c
          } else if (c === '/') {
            parser.state = S.CLOSE_TAG
            parser.tagName = ''
          } else if (c === '?') {
            parser.state = S.PROC_INST
            parser.procInstName = parser.procInstBody = ''
          } else {
            strictFail(parser, 'Unencoded <')
            // if there was some whitespace, then add that in.
            if (parser.startTagPosition + 1 < parser.position) {
              var pad = parser.position - parser.startTagPosition
              c = new Array(pad).join(' ') + c
            }
            parser.textNode += '<' + c
            parser.state = S.TEXT
          }
          continue

        case S.SGML_DECL:
          if (parser.sgmlDecl + c === '--') {
            parser.state = S.COMMENT
            parser.comment = ''
            parser.sgmlDecl = ''
            continue
          }

          if (
            parser.doctype &&
            parser.doctype !== true &&
            parser.sgmlDecl
          ) {
            parser.state = S.DOCTYPE_DTD
            parser.doctype += '<!' + parser.sgmlDecl + c
            parser.sgmlDecl = ''
          } else if (CDATAre.test(parser.sgmlDecl + c)) {
            emitNode(parser, 'onopencdata')
            parser.state = S.CDATA
            parser.sgmlDecl = ''
            parser.cdata = ''
          } else if (DOCTYPEre.test(parser.sgmlDecl + c)) {
            parser.state = S.DOCTYPE
            if (parser.doctype || parser.sawRoot) {
              strictFail(
                parser,
                'Inappropriately located doctype declaration'
              )
            }
            parser.doctype = ''
            parser.sgmlDecl = ''
          } else if (c === '>') {
            emitNode(parser, 'onsgmldeclaration', parser.sgmlDecl)
            parser.sgmlDecl = ''
            parser.state = S.TEXT
          } else if (isQuote(c)) {
            parser.state = S.SGML_DECL_QUOTED
            parser.sgmlDecl += c
          } else {
            parser.sgmlDecl += c
          }
          continue

        case S.SGML_DECL_QUOTED:
          if (c === parser.q) {
            parser.state = S.SGML_DECL
            parser.q = ''
          }
          parser.sgmlDecl += c
          continue

        case S.DOCTYPE:
          if (c === '>') {
            parser.state = S.TEXT
            emitNode(parser, 'ondoctype', parser.doctype)
            parser.doctype = true // just remember that we saw it.
          } else {
            parser.doctype += c
            if (c === '[') {
              parser.state = S.DOCTYPE_DTD
            } else if (isQuote(c)) {
              parser.state = S.DOCTYPE_QUOTED
              parser.q = c
            }
          }
          continue

        case S.DOCTYPE_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.q = ''
            parser.state = S.DOCTYPE
          }
          continue

        case S.DOCTYPE_DTD:
          if (c === ']') {
            parser.doctype += c
            parser.state = S.DOCTYPE
          } else if (c === '<') {
            parser.state = S.OPEN_WAKA
            parser.startTagPosition = parser.position
          } else if (isQuote(c)) {
            parser.doctype += c
            parser.state = S.DOCTYPE_DTD_QUOTED
            parser.q = c
          } else {
            parser.doctype += c
          }
          continue

        case S.DOCTYPE_DTD_QUOTED:
          parser.doctype += c
          if (c === parser.q) {
            parser.state = S.DOCTYPE_DTD
            parser.q = ''
          }
          continue

        case S.COMMENT:
          if (c === '-') {
            parser.state = S.COMMENT_ENDING
          } else {
            parser.comment += c
          }
          continue

        case S.COMMENT_ENDING:
          if (c === '-') {
            parser.state = S.COMMENT_ENDED
            parser.comment = textopts(parser.opt, parser.comment)
            if (parser.comment) {
              emitNode(parser, 'oncomment', parser.comment)
            }
            parser.comment = ''
          } else {
            parser.comment += '-' + c
            parser.state = S.COMMENT
          }
          continue

        case S.COMMENT_ENDED:
          if (c !== '>') {
            strictFail(parser, 'Malformed comment')
            // allow <!-- blah -- bloo --> in non-strict mode,
            // which is a comment of " blah -- bloo "
            parser.comment += '--' + c
            parser.state = S.COMMENT
          } else if (parser.doctype && parser.doctype !== true) {
            parser.state = S.DOCTYPE_DTD
          } else {
            parser.state = S.TEXT
          }
          continue

        case S.CDATA:
          var starti = i - 1
          while (c && c !== ']') {
            c = charAt(chunk, i++)
            if (c && parser.trackPosition) {
              parser.position++
              if (c === '\n') {
                parser.line++
                parser.column = 0
              } else {
                parser.column++
              }
            }
          }
          parser.cdata += chunk.substring(starti, i - 1)
          if (c === ']') {
            parser.state = S.CDATA_ENDING
          }
          continue

        case S.CDATA_ENDING:
          if (c === ']') {
            parser.state = S.CDATA_ENDING_2
          } else {
            parser.cdata += ']' + c
            parser.state = S.CDATA
          }
          continue

        case S.CDATA_ENDING_2:
          if (c === '>') {
            if (parser.cdata) {
              emitNode(parser, 'oncdata', parser.cdata)
            }
            emitNode(parser, 'onclosecdata')
            parser.cdata = ''
            parser.state = S.TEXT
          } else if (c === ']') {
            parser.cdata += ']'
          } else {
            parser.cdata += ']]' + c
            parser.state = S.CDATA
          }
          continue

        case S.PROC_INST:
          if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else if (isWhitespace(c)) {
            parser.state = S.PROC_INST_BODY
          } else {
            parser.procInstName += c
          }
          continue

        case S.PROC_INST_BODY:
          if (!parser.procInstBody && isWhitespace(c)) {
            continue
          } else if (c === '?') {
            parser.state = S.PROC_INST_ENDING
          } else {
            parser.procInstBody += c
          }
          continue

        case S.PROC_INST_ENDING:
          if (c === '>') {
            const procInstEndData = {
              name: parser.procInstName,
              body: parser.procInstBody,
            }
            validateXmlDeclarationEncoding(parser, procInstEndData)
            emitNode(parser, 'onprocessinginstruction', procInstEndData)
            parser.procInstName = parser.procInstBody = ''
            parser.state = S.TEXT
          } else {
            parser.procInstBody += '?' + c
            parser.state = S.PROC_INST_BODY
          }
          continue

        case S.OPEN_TAG:
          if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else {
            newTag(parser)
            if (c === '>') {
              openTag(parser)
            } else if (c === '/') {
              parser.state = S.OPEN_TAG_SLASH
            } else {
              if (!isWhitespace(c)) {
                strictFail(parser, 'Invalid character in tag name')
              }
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.OPEN_TAG_SLASH:
          if (c === '>') {
            openTag(parser, true)
            closeTag(parser)
          } else {
            strictFail(
              parser,
              'Forward-slash in opening tag not followed by >'
            )
            parser.state = S.ATTRIB
          }
          continue

        case S.ATTRIB:
          // haven't read the attribute name yet.
          if (isWhitespace(c)) {
            continue
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (c === '>') {
            strictFail(parser, 'Attribute without value')
            parser.attribValue = parser.attribName
            attrib(parser)
            openTag(parser)
          } else if (isWhitespace(c)) {
            parser.state = S.ATTRIB_NAME_SAW_WHITE
          } else if (isMatch(nameBody, c)) {
            parser.attribName += c
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_NAME_SAW_WHITE:
          if (c === '=') {
            parser.state = S.ATTRIB_VALUE
          } else if (isWhitespace(c)) {
            continue
          } else {
            strictFail(parser, 'Attribute without value')
            parser.tag.attributes[parser.attribName] = ''
            parser.attribValue = ''
            emitNode(parser, 'onattribute', {
              name: parser.attribName,
              value: '',
            })
            parser.attribName = ''
            if (c === '>') {
              openTag(parser)
            } else if (isMatch(nameStart, c)) {
              parser.attribName = c
              parser.state = S.ATTRIB_NAME
            } else {
              strictFail(parser, 'Invalid attribute name')
              parser.state = S.ATTRIB
            }
          }
          continue

        case S.ATTRIB_VALUE:
          if (isWhitespace(c)) {
            continue
          } else if (isQuote(c)) {
            parser.q = c
            parser.state = S.ATTRIB_VALUE_QUOTED
          } else {
            if (!parser.opt.unquotedAttributeValues) {
              error(parser, 'Unquoted attribute value')
            }
            parser.state = S.ATTRIB_VALUE_UNQUOTED
            parser.attribValue = c
          }
          continue

        case S.ATTRIB_VALUE_QUOTED:
          if (c !== parser.q) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_Q
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          parser.q = ''
          parser.state = S.ATTRIB_VALUE_CLOSED
          continue

        case S.ATTRIB_VALUE_CLOSED:
          if (isWhitespace(c)) {
            parser.state = S.ATTRIB
          } else if (c === '>') {
            openTag(parser)
          } else if (c === '/') {
            parser.state = S.OPEN_TAG_SLASH
          } else if (isMatch(nameStart, c)) {
            strictFail(parser, 'No whitespace between attributes')
            parser.attribName = c
            parser.attribValue = ''
            parser.state = S.ATTRIB_NAME
          } else {
            strictFail(parser, 'Invalid attribute name')
          }
          continue

        case S.ATTRIB_VALUE_UNQUOTED:
          if (!isAttribEnd(c)) {
            if (c === '&') {
              parser.state = S.ATTRIB_VALUE_ENTITY_U
            } else {
              parser.attribValue += c
            }
            continue
          }
          attrib(parser)
          if (c === '>') {
            openTag(parser)
          } else {
            parser.state = S.ATTRIB
          }
          continue

        case S.CLOSE_TAG:
          if (!parser.tagName) {
            if (isWhitespace(c)) {
              continue
            } else if (notMatch(nameStart, c)) {
              if (parser.script) {
                parser.script += '</' + c
                parser.state = S.SCRIPT
              } else {
                strictFail(parser, 'Invalid tagname in closing tag.')
              }
            } else {
              parser.tagName = c
            }
          } else if (c === '>') {
            closeTag(parser)
          } else if (isMatch(nameBody, c)) {
            parser.tagName += c
          } else if (parser.script) {
            parser.script += '</' + parser.tagName + c
            parser.tagName = ''
            parser.state = S.SCRIPT
          } else {
            if (!isWhitespace(c)) {
              strictFail(parser, 'Invalid tagname in closing tag')
            }
            parser.state = S.CLOSE_TAG_SAW_WHITE
          }
          continue

        case S.CLOSE_TAG_SAW_WHITE:
          if (isWhitespace(c)) {
            continue
          }
          if (c === '>') {
            closeTag(parser)
          } else {
            strictFail(parser, 'Invalid characters in closing tag')
          }
          continue

        case S.TEXT_ENTITY:
        case S.ATTRIB_VALUE_ENTITY_Q:
        case S.ATTRIB_VALUE_ENTITY_U:
          var returnState
          var buffer
          switch (parser.state) {
            case S.TEXT_ENTITY:
              returnState = S.TEXT
              buffer = 'textNode'
              break

            case S.ATTRIB_VALUE_ENTITY_Q:
              returnState = S.ATTRIB_VALUE_QUOTED
              buffer = 'attribValue'
              break

            case S.ATTRIB_VALUE_ENTITY_U:
              returnState = S.ATTRIB_VALUE_UNQUOTED
              buffer = 'attribValue'
              break
          }

          if (c === ';') {
            var parsedEntity = parseEntity(parser)
            if (
              parser.opt.unparsedEntities &&
              !Object.values(sax.XML_ENTITIES).includes(parsedEntity)
            ) {
              if ((parser.entityCount += 1) > parser.opt.maxEntityCount) {
                error(
                  parser,
                  'Parsed entity count exceeds max entity count'
                )
              }

              if ((parser.entityDepth += 1) > parser.opt.maxEntityDepth) {
                error(
                  parser,
                  'Parsed entity depth exceeds max entity depth'
                )
              }

              parser.entity = ''
              parser.state = returnState
              parser.write(parsedEntity)
              parser.entityDepth -= 1
            } else {
              parser[buffer] += parsedEntity
              parser.entity = ''
              parser.state = returnState
            }
          } else if (
            isMatch(parser.entity.length ? entityBody : entityStart, c)
          ) {
            parser.entity += c
          } else {
            strictFail(parser, 'Invalid character in entity name')
            parser[buffer] += '&' + parser.entity + c
            parser.entity = ''
            parser.state = returnState
          }

          continue

        default: /* istanbul ignore next */ {
          throw new Error(parser, 'Unknown state: ' + parser.state)
        }
      }
    } // while

    if (parser.position >= parser.bufferCheckPosition) {
      checkBufferLength(parser)
    }
    return parser
  }

  /*! http://mths.be/fromcodepoint v0.1.0 by @mathias */
  /* istanbul ignore next */
  if (!String.fromCodePoint) {
    ;(function () {
      var stringFromCharCode = String.fromCharCode
      var floor = Math.floor
      var fromCodePoint = function () {
        var MAX_SIZE = 0x4000
        var codeUnits = []
        var highSurrogate
        var lowSurrogate
        var index = -1
        var length = arguments.length
        if (!length) {
          return ''
        }
        var result = ''
        while (++index < length) {
          var codePoint = Number(arguments[index])
          if (
            !isFinite(codePoint) || // `NaN`, `+Infinity`, or `-Infinity`
            codePoint < 0 || // not a valid Unicode code point
            codePoint > 0x10ffff || // not a valid Unicode code point
            floor(codePoint) !== codePoint // not an integer
          ) {
            throw RangeError('Invalid code point: ' + codePoint)
          }
          if (codePoint <= 0xffff) {
            // BMP code point
            codeUnits.push(codePoint)
          } else {
            // Astral code point; split in surrogate halves
            // http://mathiasbynens.be/notes/javascript-encoding#surrogate-formulae
            codePoint -= 0x10000
            highSurrogate = (codePoint >> 10) + 0xd800
            lowSurrogate = (codePoint % 0x400) + 0xdc00
            codeUnits.push(highSurrogate, lowSurrogate)
          }
          if (index + 1 === length || codeUnits.length > MAX_SIZE) {
            result += stringFromCharCode.apply(null, codeUnits)
            codeUnits.length = 0
          }
        }
        return result
      }
      /* istanbul ignore next */
      if (Object.defineProperty) {
        Object.defineProperty(String, 'fromCodePoint', {
          value: fromCodePoint,
          configurable: true,
          writable: true,
        })
      } else {
        String.fromCodePoint = fromCodePoint
      }
    })()
  }
})(typeof exports === 'undefined' ? (this.sax = {}) : exports)

function meters(a,b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[0]-a[0])*rad/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1,h)));
}

function readTrack(xml) {
  if (typeof xml !== 'string' || Buffer.byteLength(xml)>3*1024*1024 || /<!DOCTYPE/i.test(xml)) throw Error('请上传 3 MB 以内的有效 GPX 文件');
  const parser = sax.parser(true, {xmlns:true});
  const stack=[], segments=[];
  let seg=null, pointEle='', pointTime='', count=0, distance=0;
  parser.onopentag = tag => {
    const name=tag.local;
    if (!stack.length && name!=='gpx') throw Error('文件根节点须为 GPX');
    const parent=stack.at(-1);
    if(name==='trkseg' && parent==='trk') { seg=[]; segments.push(seg); }
    if(name==='trkpt' && parent==='trkseg' && seg) {
      const lat=tag.attributes.lat?.value?.trim(), lon=tag.attributes.lon?.value?.trim();
      const point=[Number(lat),Number(lon)];
      if(!lat || !lon || !point.every(Number.isFinite) || Math.abs(point[0])>90 || Math.abs(point[1])>180) throw Error('轨迹含有无效坐标');
      if(++count>50000) throw Error('轨迹超过五万个点，请先简化');
      if(seg.length) distance+=meters(seg.at(-1),point);
      seg.push(point);
    }
    if(name==='ele' && parent==='trkpt') pointEle='';
    if(name==='time' && parent==='trkpt') pointTime='';
    stack.push(name);
  };
  parser.ontext=value=>{if(stack.at(-1)==='ele' && stack.at(-2)==='trkpt')pointEle+=value;if(stack.at(-1)==='time' && stack.at(-2)==='trkpt') pointTime+=value;};
  parser.onclosetag=()=>{
    const closed=stack.pop();
    if(closed==='trkseg') seg=null;
    if(closed==='ele' && stack.at(-1)==='trkpt' && seg?.length && pointEle.trim()){
      const elevation=Number(pointEle);
      if(Number.isFinite(elevation)&&elevation>=-500&&elevation<=9000)seg.at(-1)[3]=elevation;
    }
    if(closed==='time' && stack.at(-1)==='trkpt' && seg?.length && /^\d{4}-\d{2}-\d{2}T/.test(pointTime.trim()) && Number.isFinite(Date.parse(pointTime.trim()))) seg.at(-1)[2]=new Date(pointTime.trim()).toISOString();
  };
  try {parser.write(xml).close();} catch {throw Error('GPX 解析失败，请检查轨迹段和坐标');}
  if(count<2 || distance<1) throw Error('GPX 至少需要一段有移动距离的轨迹');
  const points=segments.filter(s=>s.length>=2).map(s=>s.filter((p,i)=>i===0 || i===s.length-1 || i%Math.max(1,Math.ceil(count/250))===0));
  if(points.length>80) throw Error('轨迹段过多，请按行程拆分');
  const flat=points.flat(), origin=flat[0], cos=Math.cos(origin[0]*Math.PI/180);
  const xy=points.map(s=>s.map(([lat,lon])=>[(lon-origin[1])*cos,origin[0]-lat]));
  const xs=xy.flat().map(p=>p[0]), ys=xy.flat().map(p=>p[1]);
  const left=Math.min(...xs), top=Math.min(...ys), w=Math.max(...xs)-left, h=Math.max(...ys)-top;
  const scale=Math.min(270/(w||1e-12),104/(h||1e-12));
  const lines=xy.map(s=>s.map(([x,y])=>[Math.round((x-left-w/2)*scale+150),Math.round((y-top-h/2)*scale+60)]));
  const gpx='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Trailpack" xmlns="http://www.topografix.com/GPX/1/1"><trk>'+segments.filter(s=>s.length).map(s=>'<trkseg>'+s.map(([lat,lon,time,ele])=>'<trkpt lat="'+lat+'" lon="'+lon+'">'+(ele==null?'':'<ele>'+ele+'</ele>')+(time?'<time>'+time+'</time>':'')+'</trkpt>').join('')+'</trkseg>').join('')+'</trk></gpx>';
  // Accumulate across adjacent measured points only, never across GPX segment breaks.
  const profile=[];
  let travelled=0,climb=0,pairs=0,seen=0;
  for(const segment of segments){
    let last=null;
    for(const point of segment){
      if(last)travelled+=meters(last,point);
      if(last && last[3]!=null && point[3]!=null){climb+=Math.max(0,point[3]-last[3]);pairs++;}
      if(point[3]!=null && (!last||point===segment.at(-1)||seen%Math.ceil(count/200)===0) && profile.length<380)
        profile.push([Math.round(travelled),Math.round(point[3])]);
      last=point;seen++;
    }
  }
  const summary={meters:Math.round(distance),count,lines};
  if(pairs && profile.length>1){summary.ascent=Math.round(climb);summary.profile=profile;}
  return {summary,gpx};
}


'use strict';
const makePlanStore = function planStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS saved_plans(uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, pid TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, count INTEGER NOT NULL, revision INTEGER NOT NULL, updated TEXT NOT NULL, PRIMARY KEY(uid,pid))',
  );
  function fail(message, status = 400) {
    throw Object.assign(Error(message), { status });
  }
  function str(s, max, required = false) {
    if (typeof s !== 'string' || s.length > max || (required && !s.trim()))
      fail('方案文字格式或长度有误');
    return s;
  }
  function token(s) {
    if (
      typeof s !== 'string' ||
      s.length > 100 ||
      !s.trim() ||
      /[\u0000-\u001f]/.test(s)
    )
      fail('方案编号无效');
    return s;
  }
  function normalize(raw) {
    if (!raw || !Array.isArray(raw.items) || raw.items.length > 1500)
      fail('方案装备数量无效');
    const ids = new Set();
    const items = raw.items.map((i) => {
      if (
        !i ||
        !['背负', '庇护', '睡眠', '炊事', '服装', '配件', '补给'].includes(
          i.category,
        ) ||
        !['基础', '穿戴', '消耗'].includes(i.mode) ||
        !Number.isFinite(i.grams) ||
        i.grams < 0 ||
        i.grams > 100000 ||
        !Number.isInteger(i.qty) ||
        i.qty < 1 ||
        i.qty > 999 ||
        typeof i.checked !== 'boolean' ||
        ids.has(i.id)
      )
        fail('装备明细无效');
      ids.add(token(i.id));
      return {
        id: i.id,
        name: str(i.name, 240, true),
        brand: str(i.brand || '', 100),
        category: i.category,
        mode: i.mode,
        qty: i.qty,
        grams: i.grams,
        checked: i.checked,
        spec: str(i.spec || '', 500),
        catalogId: str(i.catalogId || '', 100),
      };
    });
    return {
      id: token(raw.id),
      name: str(raw.name, 65, true),
      region: str(raw.region || '', 120),
      tag: str(raw.tag || '', 120),
      items,
    };
  }
  return {
    list(uid) {
      return db
        .prepare(
          'SELECT pid AS id,name,count,revision,updated FROM saved_plans WHERE uid=? ORDER BY updated DESC,pid',
        )
        .all(uid);
    },
    get(uid, id) {
      const row = db
        .prepare('SELECT body FROM saved_plans WHERE uid=? AND pid=?')
        .get(uid, token(id));
      if (!row) fail('此账号没有这个方案', 404);
      return JSON.parse(row.body);
    },
    save(uid, data) {
      const plan = normalize(data.plan),
        revision = data.revision;
      if (!Number.isInteger(revision) || revision < 0) fail('方案版本无效');
      const row = db
        .prepare('SELECT revision FROM saved_plans WHERE uid=? AND pid=?')
        .get(uid, plan.id);
      if ((row?.revision || 0) !== revision)
        fail('账号内的方案已有更新，请重新查看后再保存', 409);
      if (
        !row &&
        db.prepare('SELECT count(*) AS n FROM saved_plans WHERE uid=?').get(uid)
          .n >= 150
      )
        fail('最多保存 150 个账号方案');
      const count = plan.items.reduce((a, i) => a + i.qty, 0);
      db.prepare(
        'INSERT INTO saved_plans VALUES(?,?,?,?,?,?,?) ON CONFLICT(uid,pid) DO UPDATE SET name=excluded.name,body=excluded.body,count=excluded.count,revision=excluded.revision,updated=excluded.updated',
      ).run(
        uid,
        plan.id,
        plan.name,
        JSON.stringify(plan),
        count,
        revision + 1,
        new Date().toISOString(),
      );
      return { revision: revision + 1 };
    },
  };
};

const db={exec:sql=>nativeSql('exec',sql,'[]'),prepare(sql){const call=(mode,args)=>JSON.parse(nativeSql(mode,sql,JSON.stringify(args)));return {get:(...args)=>call('one',args),all:(...args)=>call('all',args),run:(...args)=>call('run',args)}}};
const hikingRoutes=new Map(JSON.parse(routeData).map(r=>[r.id,r]));
const crypto={randomBytes:n=>({toString:()=>randomHex(n)}),scryptSync:(pass,salt)=>{const hex=scryptHex(pass,salt);return {toString:()=>hex,hex}},timingSafeEqual:(a,b)=>sameHex(a.hex,b.hex)};
const Buffer={byteLength:byteLength,from:(s,type)=>type==='hex'?{hex:s}:s};
function readPhoto(s){if(typeof s!=='string'||!s.startsWith('data:image/jpeg;base64,')||s.length>2800000)throw Error('照片须为压缩后的 JPEG');const data=cleanPhoto(s.slice(23));if(!data)throw Error('照片无法读取或尺寸过大');return {$binary:data};}
let publicOrigin={origin:''},publicMode=false,quick=false;
function handle(method,pathname,id,scope,rawHeaders,raw,ip,origin,isQuick){
 publicOrigin.origin=origin;publicMode=!!origin;quick=isQuick;
 const res={code:200,headers:{},body:'',setHeader(k,v){this.headers[k]=v;},end(s){this.body=s;}};
 try{api({method,headers:JSON.parse(rawHeaders),raw,socket:{remoteAddress:ip}},res,{pathname,searchParams:{get:k=>k==='id'?id:k==='scope'?scope:null}});}
 catch(e){res.code=e.status||400;res.setHeader('Content-Type','application/json; charset=utf-8');res.body=JSON.stringify({error:e.status||e instanceof Error?e.message:'操作失败，请检查输入后重试'});}
 return JSON.stringify(res);
}
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, profile TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER REFERENCES users(id), expires INTEGER);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY, uid INTEGER REFERENCES users(id), kind TEXT, title TEXT, region TEXT, day TEXT, body TEXT, gear TEXT, track TEXT, photo BLOB, status TEXT DEFAULT 'live', created TEXT DEFAULT CURRENT_TIMESTAMP, previous INTEGER REFERENCES posts(id));
CREATE TABLE IF NOT EXISTS invites(id INTEGER PRIMARY KEY, sender INTEGER REFERENCES users(id), recipient INTEGER REFERENCES users(id), note TEXT, state TEXT DEFAULT '待回复', reply TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS open_invite ON invites(sender,recipient) WHERE state='待回复';`);
if(!db.prepare('PRAGMA table_info(posts)').all().some(c=>c.name==='evidence')) db.exec('ALTER TABLE posts ADD COLUMN evidence TEXT');
db.exec("UPDATE posts SET status='private' WHERE status IN ('peer','staff','back')");
const savedPlans=makePlanStore(db);
const one=(sql,...args)=>db.prepare(sql).get(...args);
const all=(sql,...args)=>db.prepare(sql).all(...args);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
function string(val,min,max,label){
  if(typeof val!=='string' || val.trim().length<min || val.trim().length>max) fail(label+'长度须为 '+min+'–'+max+' 个字符');
  return val.trim();
}
function choice(val,choices){if(!choices.includes(val)) fail('选项无效');return val;}
function date(val){
  if(typeof val!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(val) || !Number.isFinite(Date.parse(val)) || new Date(val).toISOString().slice(0,10)!==val) fail('日期无效');
  return val;
}
const categories=['背负','庇护','睡眠','炊事','服装','配件','补给'];
const paces=['休闲','匀速','快走'];
const publicUser=u=>u?{id:u.id,name:u.name,profile:u.profile?JSON.parse(u.profile):null}:null;

const authHits=new Map();
function limitAuth(ip) {
  const now=Date.now();
  if(authHits.size>2000) for(const [k,v] of authHits) if(v.end<now) authHits.delete(k);
  const slot=authHits.get(ip);
  if(!slot || slot.end<now) authHits.set(ip,{count:1,end:now+600000});
  else if(++slot.count>60) fail('尝试次数太多，请稍后再试',429);
}
function tokenOf(req){return /(?:^|;\s*)sid=([\da-f]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]||'';}
function getUser(req){return one('SELECT u.* FROM users u JOIN sessions s ON s.uid=u.id WHERE s.token=? AND s.expires>?',tokenOf(req),Date.now());}
function signIn(res,uid){
  const token=crypto.randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires<=?',Date.now());
  run('INSERT INTO sessions VALUES(?,?,?)',token,uid,Date.now()+30*86400000);
  res.setHeader('Set-Cookie','sid='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000'+(publicMode?'; Secure':''));
}

const selectPosts=`SELECT p.id,p.uid,u.name AS author,s.tint,s.avatar_key AS avatarKey,p.kind,p.title,p.region,p.day,p.body,p.gear,p.track,(p.evidence IS NOT NULL) AS hasEvidence,(p.photo IS NOT NULL) AS hasPhoto,p.status,p.previous,p.created FROM posts p JOIN users u ON p.uid=u.id LEFT JOIN summit_profiles s ON s.uid=u.id`;
function toPost(p){return {...p,gear:p.gear?JSON.parse(p.gear):null,track:p.track?JSON.parse(p.track):null};}
function canSee(p,u){return p.status==='live' || (u && p.uid===u.id);}
function record(input,u){
  const kind=choice(input.kind,['经历','路线','交通','装备']);
  const status=choice(input.visibility||'live',['live','private']);
  const title=string(input.title,2,65,'标题'), region=string(input.region,1,50,'地区或品牌');
  const day=date(input.day), text=string(input.body,6,2400,'说明');
  if(day>new Date(Date.now()+14*3600000).toISOString().slice(0,10)) fail('记录日期不能晚于今天');
  let previous=null,old=null;
  if(input.previous) {
    old=one('SELECT * FROM posts WHERE id=?',Number(input.previous));
    if(!old || old.kind!==kind || old.uid!==u.id || old.status==='archived') fail('此记录无法编辑',409);
    previous=old.id;
  }
  const own=old?.uid===u.id;
  let track=null,photo=null,gear=null,evidence=null;
  if(input.gpx) {
    const parsed=readTrack(input.gpx);
    track=JSON.stringify(parsed.summary);
    evidence=parsed.gpx;
  } else if(own) {track=old.track;evidence=old.evidence;}
  if(input.photo) photo=readPhoto(input.photo); else if(own) photo=old.photo;
  if(kind==='经历' && !track) fail('请上传 GPX 轨迹');
  if(kind==='装备'){
    const g=input.gear||{};
    if(!Number.isFinite(g.grams)||g.grams<=0||g.grams>50000) fail('装备克重须大于 0 且不超过 50000');
    gear=JSON.stringify({grams:g.grams,category:choice(g.category,categories),spec:string(g.spec,1,120,'称量规格')});
  }
  db.exec('BEGIN IMMEDIATE');
  try{
    if(previous) run("UPDATE posts SET status='archived' WHERE id=?",previous);
    const id=Number(run('INSERT INTO posts(uid,kind,title,region,day,body,gear,track,photo,status,previous,evidence) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',u.id,kind,title,region,day,text,gear,track,photo,status,previous,evidence).lastInsertRowid);
    db.exec('COMMIT');
    return {id,status};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
function setVisibility(d,u){
  const p=one('SELECT id,uid,status FROM posts WHERE id=?',Number(d.id));
  if(!p || p.status==='archived') fail('记录状态已变化，请刷新',409);
  if(p.uid!==u.id) fail('只有作者可以调整可见范围',403);
  const status=choice(d.visibility,['live','private']);
  run('UPDATE posts SET status=? WHERE id=?',status,p.id);
  return {status};
}
const json=(res,obj)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(obj));};
function api(req,res,url){
  res.setHeader('Cache-Control','no-store');
  const u=getUser(req), route=url.pathname, uid=u?.id||0;
  if(req.method==='GET'){
    if(route==='/api/expedition'){if(!u)fail('请先登录',401);return json(res,readExpedition(uid));}
    if(route.startsWith('/api/social/'))return socialRead(route.slice(12),uid,url.searchParams.get('id'),url.searchParams.get('scope'),res);
    if(route==='/api/routes')return json(res,publishedRoutes());
    if(route==='/api/book'){if(!u)fail('请先登录',401);return json(res,readBook(uid));}
    if(route==='/api/plans'||route==='/api/plan'){if(!u)fail('请先登录',401);return json(res,route==='/api/plans'?savedPlans.list(uid):savedPlans.get(uid,url.searchParams.get('id')));}
    if(route==='/api/me') return json(res,u?{...publicUser(u),...one('SELECT tint,avatar_key AS avatarKey FROM summit_profiles WHERE uid=?',uid),registrations:all('SELECT place_key AS key,seq AS revision,profile FROM registrations WHERE uid=? ORDER BY seq DESC',uid).map(r=>({...JSON.parse(r.profile),key:r.key,revision:r.revision}))}:null);
    if(route==='/api/post'){
      const p=one(selectPosts+' WHERE p.id=?',Number(url.searchParams.get('id')));
      if(!p||!canSee(p,u)) fail('此记录未公开或不存在',403);
      return json(res,toPost(p));
    }
    if(route==='/api/posts'){
      const scope=choice(url.searchParams.get('scope')||'live',['live','mine']);
      if(scope!=='live'&&!u) fail('请先登录',401);
      const where=scope==='mine'?"p.uid=? AND p.status<>'archived'":"p.status='live'";
      const params=scope==='mine'?[uid]:[];
      return json(res,all(selectPosts+' WHERE '+where+' ORDER BY p.id DESC',...params).map(toPost));
    }
    if(route==='/api/track'){
      const p=one('SELECT uid,evidence FROM posts WHERE id=?',Number(url.searchParams.get('id')));
      if(!u || !p?.evidence || p.uid!==uid) fail('此 GPX 原文件仅对作者本人开放',403);
      res.setHeader('Content-Type','application/gpx+xml');
      res.setHeader('Content-Disposition','attachment; filename="trail.gpx"');
      return res.end(p.evidence);
    }
    if(route==='/api/photo'){
      const id=Number(url.searchParams.get('id')),p=one('SELECT uid,status FROM posts WHERE id=?',id);
      if(!p || !canSee(p,u)) fail('照片不可用',404);
      const photo=one('SELECT photo FROM posts WHERE id=?',id).photo;
      if(!photo) fail('没有照片',404);
      res.setHeader('Content-Type','image/jpeg');return res.end(Buffer.from(photo));
    }
    if(route==='/api/people'){
      const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
      const members=all('SELECT u.id,u.name,r.profile,s.tint,s.avatar_key AS avatarKey FROM users u JOIN registrations r ON r.uid=u.id LEFT JOIN summit_profiles s ON s.uid=u.id WHERE u.id<>? AND r.end_day>=? ORDER BY r.seq DESC',uid,today);
      const byUser=new Map();
      if(members.length){
        const trips=all("SELECT uid,id,title,region,day,track FROM posts p WHERE p.kind='经历' AND p.status='live' AND p.uid<>? AND EXISTS(SELECT 1 FROM registrations r WHERE r.uid=p.uid AND r.end_day>=?) ORDER BY p.uid,p.day DESC",uid,today);
        for(const t of trips){
          if(!byUser.has(t.uid))byUser.set(t.uid,[]);
          byUser.get(t.uid).push({id:t.id,title:t.title,region:t.region,day:t.day,meters:t.track?JSON.parse(t.track).meters:0});
        }
      }
      return json(res,members.map(p=>({...p,profile:JSON.parse(p.profile),trips:byUser.get(p.id)||[]})));
    }
    if(route==='/api/invites'&&u) return json(res,all('SELECT i.*,a.name AS senderName,b.name AS recipientName,peer.tint,peer.avatar_key AS avatarKey FROM invites i JOIN users a ON a.id=i.sender JOIN users b ON b.id=i.recipient LEFT JOIN summit_profiles peer ON peer.uid=CASE WHEN i.recipient=? THEN i.sender ELSE i.recipient END WHERE sender=? OR recipient=? ORDER BY i.id DESC',uid,uid,uid));
    fail('找不到此资源',404);
  }
  if(req.method!=='POST') fail('不支持此操作',405);
  if(req.headers.origin && (publicMode ? req.headers.origin!==publicOrigin.origin : (req.headers.origin!=='http://'+req.headers.host && req.headers.origin!=='https://'+req.headers.host))) fail('来源无效',403);
  if(!/^application\/json\b/.test(req.headers['content-type']||''))fail('请求格式无效',415);let d;try{d=JSON.parse(req.raw);}catch{}if(!d||typeof d!=='object'||Array.isArray(d))fail('请求内容无效');
  if(route==='/api/register'||route==='/api/login'){
    const client=quick&&validIp(req.headers['cf-connecting-ip']||'')?req.headers['cf-connecting-ip']:req.socket.remoteAddress;
    limitAuth(client);
    const name=string(d.name,2,24,'昵称'),password=string(d.password,8,128,'密码');
    if(route==='/api/register'){
      if(one('SELECT id FROM users WHERE name=?',name)) fail('昵称已被使用',409);
      const salt=crypto.randomBytes(16).toString('hex'),hash=crypto.scryptSync(password,salt,64).toString('hex');
      const id=Number(run('INSERT INTO users(name,salt,hash) VALUES(?,?,?)',name,salt,hash).lastInsertRowid);
      signIn(res,id);return json(res,{ok:true});
    }
    const user=one('SELECT * FROM users WHERE name=?',name);
    const supplied=crypto.scryptSync(password,user?.salt||'unregistered',64);
    if(!user||!crypto.timingSafeEqual(supplied,Buffer.from(user.hash,'hex'))) fail('昵称或密码错误',401);
    signIn(res,user.id);return json(res,{ok:true});
  }
  if(!u) fail('请先登录',401);
  if(route==='/api/expedition')return json(res,playExpedition(uid,d));
  if(route.startsWith('/api/social/'))return socialWrite(route.slice(12),uid,d,res);
  if(route==='/api/book')return json(res,updateBook(uid,d));
  if(route==='/api/plan')return json(res,saveLegacyPlan(uid,d));
  if(route==='/api/logout'){run('DELETE FROM sessions WHERE token=?',tokenOf(req));res.setHeader('Set-Cookie','sid=; Path=/; Max-Age=0; SameSite=Strict; HttpOnly'+(publicMode?'; Secure':''));}
  else if(route==='/api/post') return json(res,record(d,u));
  else if(route==='/api/visibility') return json(res,setVisibility(d,u));
  else if(route==='/api/profile'){
    let value=null;
    if(d.enabled){
      const start=date(d.start),end=date(d.end);
      if(end<start || end<new Date(Date.now()+8*3600000).toISOString().slice(0,10)) fail('请填写有效的未来出行时间段');
      const routeId=d.routeId||'';
      const selected=routeId&&(hikingRoutes.get(routeId)||publishedRoutes().find(r=>r.id===routeId));
      if(routeId&&!selected) fail('请从路线库选择有效路线');
      const region=routeId?selected.place:string(d.region,1,50,'目的地');
      value=JSON.stringify({region,routeId,start,end,pace:choice(d.pace,paces),bio:string(d.bio||'',0,220,'同行说明')});
    }
    saveRegistration(uid,value,u.profile,d.editKey,d.revision);
  } else if(route==='/api/invite'){
    const to=one('SELECT id,profile FROM users WHERE id=?',Number(d.to));
    if(!to||to.id===uid||!one('SELECT 1 FROM registrations WHERE uid=? AND end_day>=?',to.id,new Date(Date.now()+8*3600000).toISOString().slice(0,10))) fail('对方暂未开放组队');
    if(one("SELECT id FROM invites WHERE sender=? AND recipient=? AND state='待回复'",uid,to.id)) fail('已发出邀请，请等待回复',409);
    run('INSERT INTO invites(sender,recipient,note) VALUES(?,?,?)',uid,to.id,string(d.note,2,240,'邀请留言'));
  } else if(route==='/api/reply'){
    const state=choice(d.state,['已接受','已婉拒']),reply=string(d.reply||'',0,240,'回复');
    if(!run("UPDATE invites SET state=?,reply=? WHERE id=? AND recipient=? AND state='待回复'",state,reply,Number(d.id),uid).changes) fail('邀请状态已变化',409);
  } else fail('找不到此操作',404);
  json(res,{ok:true});
}

db.exec("CREATE TABLE IF NOT EXISTS book_state(uid INTEGER PRIMARY KEY REFERENCES users(id), active TEXT, revision INTEGER NOT NULL)");
function bookInfo(uid){
  return one("SELECT active,revision FROM book_state WHERE uid=?",uid)||{active:'',revision:0};
}
function readBook(uid){
  const state=bookInfo(uid);
  const plans=all("SELECT body FROM saved_plans WHERE uid=? ORDER BY updated DESC,pid",uid).map(r=>JSON.parse(r.body));
  return {revision:state.revision,book:plans.length?{version:1,active:plans.some(p=>p.id===state.active)?state.active:plans[0].id,plans}:null};
}
function updateBook(uid,d){
  db.exec('BEGIN IMMEDIATE');
  try{
    const state=bookInfo(uid);
    if(d.owner!==undefined&&d.owner!==uid)fail('当前账号已切换，请刷新页面',409);
    if(d.revision!==state.revision)fail('方案在其他设备上有更新，请刷新后再编辑',409);
    if(!Array.isArray(d.changed)||d.changed.length>150)fail('方案数量有误');
    for(const plan of d.changed){
      const prior=one('SELECT revision FROM saved_plans WHERE uid=? AND pid=?',uid,plan.id);
      savedPlans.save(uid,{plan,revision:prior?.revision||0});
    }
    if(typeof d.active!=='string'||!one('SELECT 1 FROM saved_plans WHERE uid=? AND pid=?',uid,d.active))fail('当前方案无效');
    run("INSERT OR REPLACE INTO book_state(uid,active,revision) VALUES(?,?,?)",uid,d.active,state.revision+1);
    db.exec('COMMIT');return {revision:state.revision+1};
  }catch(e){db.exec('ROLLBACK');throw e;}
}
function publishedRoutes(){
  const rows=all("SELECT id,previous FROM posts WHERE kind='路线'");
  const parents=new Map(rows.map(p=>[p.id,p.previous]));
  return all("SELECT id,title,region,body FROM posts WHERE kind='路线' AND status='live' ORDER BY id DESC").map(p=>{
    let root=p.id;const seen=new Set();
    while(parents.get(root)&&!seen.has(root)){seen.add(root);root=parents.get(root);}
    const place=Array.from(hikingRoutes.values()).find(r=>r.place===p.region);
    return {id:'post-'+root,name:p.title,place:p.region,province:place?.province||'山友发布',placeId:place?.placeId||('community-'+p.region),lat:place?.lat??null,lon:place?.lon??null,via:p.body.slice(0,120),source:'/?post='+p.id+'#field',sourceLabel:'查看山友路线'};
  });
}

function saveLegacyPlan(uid,d){
 db.exec('BEGIN IMMEDIATE');
 try{
  const result=savedPlans.save(uid,d),state=bookInfo(uid);
  run('INSERT OR REPLACE INTO book_state(uid,active,revision) VALUES(?,?,?)',uid,state.active||d.plan.id,state.revision+1);
  db.exec('COMMIT');return result;
 }catch(e){db.exec('ROLLBACK');throw e;}
}

db.exec("CREATE TABLE IF NOT EXISTS registrations(seq INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER NOT NULL REFERENCES users(id),place_key TEXT NOT NULL,profile TEXT NOT NULL,end_day TEXT NOT NULL,UNIQUE(uid,place_key)); CREATE INDEX IF NOT EXISTS registration_end ON registrations(end_day)");
function registrationKey(p){return p.routeId?'route:'+p.routeId:'place:'+p.region;}
function putRegistration(uid,text){
 const p=JSON.parse(text);
 run('INSERT OR REPLACE INTO registrations(uid,place_key,profile,end_day) VALUES(?,?,?,?)',uid,registrationKey(p),text,p.end);
}
function saveRegistration(uid,value,previous,editKey,revision){
 db.exec('BEGIN IMMEDIATE');
 try{
  const key=value?registrationKey(JSON.parse(value)):'';
  if(editKey && typeof editKey!=='string')fail('登记编号无效');
  const oldKey=editKey||(!value&&previous?registrationKey(JSON.parse(previous)):'');
  const existing=one('SELECT seq FROM registrations WHERE uid=? AND place_key=?',uid,oldKey||key);
  if((editKey&&!existing)||(revision!==undefined&&revision!==(existing?.seq||0)))
    fail('这条登记已在另一台设备上修改或取消，请刷新后再操作',409);
  if(oldKey&&oldKey!==key){
   if(key&&one('SELECT seq FROM registrations WHERE uid=? AND place_key=?',uid,key))fail('已登记这条路线，请从该条行程修改',409);
   run('DELETE FROM registrations WHERE uid=? AND place_key=?',uid,oldKey);
  }
  if(value)putRegistration(uid,value);
  const latest=one('SELECT profile FROM registrations WHERE uid=? ORDER BY seq DESC LIMIT 1',uid);
  run('UPDATE users SET profile=? WHERE id=?',latest?.profile||null,uid);
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
for(const u of all('SELECT id,profile FROM users WHERE profile IS NOT NULL AND NOT EXISTS (SELECT 1 FROM registrations r WHERE r.uid=users.id)'))putRegistration(u.id,u.profile);

'use strict';
const Expedition = (() => {
  const routes = [
    {id:'moss',name:'苔原旧邮道',label:'入门',photo:'season-summer.jpg',goal:10,
     brief:'信封里夹着一枚压扁的蕨叶。你答应在溪谷涨水以前，把它送回山那边的木屋。',
     stops:['杉木坡','倒木溪','蕨叶邮所'],scenes:['起点的木牌歪向林子。一排新脚印通往高处，溪边的长路上还能看见旧邮标。','一棵倒木横在溪上。树皮上刻着半枚邮戳，另一半像是被谁带走了。','树林尽头冒出一截红烟囱。屋檐下的风铃已经锈住，信箱却刚刚刷过漆。'],
     clues:['木牌背面的寄件人缩写','藏在树洞里的半枚邮戳','蕨叶邮所的旧门牌'],letter:'收信人把蕨叶摊在旧地图上。那是他母亲标过的最后一条路。'},
    {id:'mist',name:'白雾观测线',label:'进阶',photo:'season-autumn.jpg',goal:14,
     brief:'一个停用的观测站，昨晚又亮起了一盏灯。你的行囊里是一封迟了七年的值班交接信。',
     stops:['雾杉哨','石海','白塔'],scenes:['雾杉哨的钟停在四点。低处传来水声，高一些的踏石上留着粉笔号。','碎石上躺着一只百叶箱，里面的记录纸仍被石块压着。云底正在降下来。','白塔时隐时现，塔门前排着一圈空玻璃瓶。最高的瓶子里插着一根松枝。'],
     clues:['雾杉哨的值班表','最后一页云量记录','写在瓶底的回信地址'],letter:'守塔人读到最后一行，把灯转向山谷。许多年没有交接的那一班，终于结束了。'},
    {id:'snow',name:'雪隘末班邮',label:'挑战',photo:'season-winter.jpg',goal:18,
     brief:'末班邮车没有越过雪隘。你在车站签下名字，替司机走完最后一程。',
     stops:['白桦站','风口石墙','蓝窗客栈'],scenes:['白桦站外只剩一对窄窄的车辙。站长把邮袋递出来，雪又盖住了回程的脚印。','风口的石墙背面贴着褪色的班次表。有一行字是今天才写上去的。','雪坡下，蓝色窗框在暮光里亮得出奇。有人用手掌擦开一扇结霜的窗。'],
     clues:['邮车的铜号码牌','风口遗失的车票','蓝窗上的童年刻痕'],letter:'客栈主人认出了司机的字。她把门旁那盏等车的灯，第一次提进了屋里。'}
  ];
const terrains=[
    {season:'初夏',surface:'林地与土径',heights:[860,940,1050,980,1100,990,930],base:18,winter:false,rough:1,sunrise:340,sunset:1150},
    {season:'深秋',surface:'山脊与碎石坡',heights:[1450,1600,1780,1710,1900,2030,1830],base:10,winter:false,rough:1.16,sunrise:395,sunset:1060},
    {season:'隆冬',surface:'积雪与风口',heights:[1850,1990,2130,2230,2390,2290,2040],base:-4,winter:true,rough:1.4,sunrise:435,sunset:1010}
  ];
  routes.forEach((r,i)=>Object.assign(r,terrains[i]));
  const CAP=16000,mail=240,containers=210;
  const estimates={'背负':850,'庇护':1200,'睡眠':750,'炊事':350,'服装':320,'配件':160,'补给':400};
  const effects={'背负':'背包自重计入负重','庇护':'有遮蔽时休息更充分','睡眠':'保温装备影响露营恢复','炊事':'炉具配燃料可热餐','服装':'防雨或保温取决于品类','配件':'照明装备支持夜行','补给':'食物与饮水会逐步消耗'};
  const actions={walk:'按邮标行进',push:'加快步速',search:'停步查访',camp:'休息半小时',sleep:'宿营至清晨',gear:'使用现场装备',home:'转入返程',stop:'结束委托'};
  const routeOf=s=>routes.find(r=>r.id===s.route);
  const stage=s=>Math.min(2,Math.floor(s.km*3/routeOf(s).goal));
  const weight=kit=>kit.reduce((a,x)=>a+x.grams*x.qty,0);
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function item(raw){
    const estimated=raw.estimated===true||!Number.isFinite(raw.grams);
    return {name:raw.name,brand:raw.brand||'',category:raw.category,grams:Number.isFinite(raw.grams)?raw.grams:(estimates[raw.category]||250),estimated,qty:raw.qty??1,mode:raw.mode||'基础'};
  }
  const tools={
    lamp:/头灯|手电|headlamp|headlight|NU20|NU25/i,
    stove:/炉头|气炉|炉具|stove|burner|300t/i,
    shelter:/帐篷|天幕|\btent\b|\btarp\b/i,
    bag:/睡袋|sleeping bag|quilt/i,
    shell:/雨衣|雨披|冲锋衣|防水外套|rain jacket|hardshell|poncho/i,
    warm:/羽绒服|抓绒|保暖内衣|down jacket|fleece|thermal base/i
  };
  function tool(kit,k){return kit.find(x=>tools[k].test(x.name));}
  function packing(kit,water=2500,food=750){
    if(!Number.isInteger(water)||water<500||water>5000||water%250||!Number.isInteger(food)||food<250||food>2000||food%50)throw Error('配发饮水须为 0.5–5 L，干粮须为 250–2000 g，并使用面板给出的刻度');
    let dry=0,worn=0;
    for(const x of kit){
      if(!Number.isFinite(x.grams)||x.grams<0||!Number.isSafeInteger(x.qty)||x.qty<1)throw Error('装备重量或数量有误');
      const g=x.grams*x.qty;
      if(x.mode==='穿戴')worn+=g;
      else if(x.mode==='消耗'&&/^(饮用水|水|清水|瓶装水)$/.test(x.name))water+=Math.round(g);
      else if(x.mode==='消耗'&&/干粮|能量棒|坚果|饼干|冻干餐/.test(x.name))food+=Math.round(g);
      else dry+=g;
    }
    const fuel=tool(kit,'stove')?60:0;
    const base=mail+containers+(fuel?90:0)+(kit.some(x=>x.category==='背负')?0:650);
    return {dry,worn,base,water,food,fuel,total:dry+base+water+food+fuel};
  }
  const load=s=>s.dry+s.base+s.water+s.food+s.fuel;
  function elevation(r,km){
    const pos=clamp(km/r.goal,0,1)*(r.heights.length-1),i=Math.floor(pos);
    return Math.round(r.heights[i]+((r.heights[i+1]??r.heights[i])-r.heights[i])*(pos-i));
  }
  function slopes(r,from,to){
    let up=0,down=0,last=elevation(r,from);
    const mid=r.heights.map((_,i)=>i*r.goal/(r.heights.length-1)).filter(k=>k>Math.min(from,to)&&k<Math.max(from,to));
    if(to<from)mid.reverse();
    for(const k of [...mid,to]){const h=elevation(r,k);up+=Math.max(0,h-last);down+=Math.max(0,last-h);last=h;}
    return {up,down};
  }
  function conditions(s){
    const r=routeOf(s),clock=s.minutes%1440,night=clock<r.sunrise||clock>=r.sunset;
    const front=(1+Math.sin(s.seed*1.7+s.minutes/230))/2;
    const temp=Math.round(r.base+4*Math.cos((clock-860)*Math.PI/720)-(elevation(r,s.km)-r.heights[0])*0.006-3*front);
    const wind=Math.round(4+front*12+(r.rough-1)*18+Math.abs(Math.sin(s.minutes/110))*3);
    const wet=front>.68;const sky=wet?(temp<=0?'降雪':temp<=2?'雨夹雪':'小雨'):front>.38?'多云':'晴';
    return {temp,wind,night,wet,sky,clock};
  }
  function start(route,kit,seed,supplies={}){
    if(!routes.some(r=>r.id===route)||!kit.length)throw Error('请选择邮路和装备');
    const p=packing(kit,supplies.water,supplies.food);
    if(p.total>CAP)throw Error('超过本次邮务限重 '+(CAP/1000)+' kg，请减少装备或补给');
    return {version:2,route,kit,seed,turn:0,minutes:450,km:0,energy:100,dry:p.dry,base:p.base,worn:p.worn,water:p.water,food:p.food,fuel:p.fuel,marks:[],used:[],returning:false,status:'active',log:['07:30 从起点交接邮袋。']};
  }
  function upgrade(old){
    if(!old||old.version===2)return old;
    const p=packing(old.kit);
    return {...old,version:2,dry:p.dry,worn:p.worn,base:p.base,water:p.water,food:Math.max(0,old.food)*75,fuel:p.fuel,minutes:450+old.turn*45,energy:clamp(Math.round(old.energy*100/24),0,100),returning:false,log:old.log.concat('旧行程已换算至新规则；补录饮水，按原里程继续。')};
  }
  const events=[
    {label:'照读路牌',hint:'旧牌内侧的刻线埋在阴影里。',tool:'头灯或手电',type:'lamp'},
    {label:'开炉做热餐',hint:'中转点有一处挡风的炊事台。',tool:'炉具及余气',type:'stove'},
    {label:'支起遮蔽休整',hint:'平整的营地旁有天然风障。',tool:'帐篷或天幕',type:'shelter'}
  ];
  function encounter(s){const i=(stage(s)+routes.indexOf(routeOf(s)))%3,e=events[i];return {...e,index:i,item:tool(s.kit,e.type),used:(s.used||[]).includes(i)};}
  function timeLabel(minutes){const t=minutes%1440;return 'D'+(1+Math.floor(minutes/1440))+' '+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');}
  function cost(s,a){
    const r=routeOf(s),c=conditions(s),e=encounter(s);
    const d={km:0,mins:0,energy:0,water:0,food:0,fuel:0,up:0,down:0,reason:''};
    const walking=a==='walk'||a==='push';
    const heavy=(load(s)+s.worn*.5)/1000,protection=tool(s.kit,'shell');
    const windExposure=Math.max(0,c.wind-10)*(protection ? 0.15 : 0.35);
    const cold=Math.max(0,6-c.temp+windExposure)*(tool(s.kit,'warm') ? 0.4 : 1);
    if(walking){
      const distance=Math.min(2,s.returning?s.km:r.goal-s.km);d.km=s.returning?-distance:distance;
      Object.assign(d,slopes(r,s.km,s.km+d.km));
      const effort=distance/4.4+d.up/620+d.down/1500;
      d.mins=Math.max(1,Math.ceil(60*effort*r.rough*(1+heavy*.022)*(c.wet?1.13:1)*(c.night?1.3:1)/(a==='push'?1.18:1)));
      d.energy=-Math.ceil((distance*2.5+d.up*.031+d.down*.009)*(1+heavy*.026)*(1+cold*.021+(c.wet&&!protection ? 0.12 : 0))*(a==='push'?1.33:1));
      if((c.night||(c.clock<r.sunset&&c.clock+d.mins>r.sunset))&&!tool(s.kit,'lamp'))d.reason='这段会在夜间行走，需要照明';
    }else if(a==='camp'||a==='sleep'){
      d.mins=a==='camp'?30:1440+r.sunrise-c.clock;
      if(a==='sleep'&&c.clock<r.sunrise)d.mins=r.sunrise-c.clock;
      if(a==='sleep'&&(!c.night&&c.clock<r.sunset-90))d.reason='临近日落后可以过夜';
      if(a==='sleep'&&(!tool(s.kit,'shelter')||!tool(s.kit,'bag')))d.reason='露营过夜需要遮蔽和睡袋';
      const gain=Math.max(1,9-(c.wet&&!tool(s.kit,'shelter')?3:0)-Math.floor(cold/4));
      d.energy=Math.min(100-s.energy,a==='sleep'?Math.min(48,Math.round(d.mins/60*gain)):gain);
      if(a==='camp'&&s.energy===100)d.reason='体力已满';
    }else if(a==='search'){
      d.mins=22;d.energy=-2;if(s.marks.includes(stage(s)))d.reason='此处线索已记录';
    }else if(a==='gear'){
      d.mins=e.type==='lamp'?12:e.type==='stove'?30:45;d.energy=e.type==='lamp'?-1:Math.min(100-s.energy,e.type==='stove'?10:12);
      if(!e.item||e.used)d.reason=e.used?'此处已使用过':'需要'+e.tool;
      if(e.type==='stove'){d.fuel=8;if(s.fuel<8)d.reason='炉具燃料不足';}
    }else if(a==='home'){if(s.returning)d.reason='正在返程';return d;}
    else if(a==='stop')return d;
    else throw Error('未知行动');
    d.water=Math.ceil(d.mins*(walking?3.7+(a==='push'?1.2:0)+Math.max(0,c.temp-12)*.12:a==='sleep'?.55:1.6));
    d.food=Math.ceil(d.mins*(walking?.85:a==='sleep'?.24:.45))+(a==='gear'&&e.type==='stove'?55:0);
    if(d.water>s.water)d.reason='余水不足以完成这段行动';
    if(d.food>s.food)d.reason='余粮不足以完成这段行动';
    return d;
  }
  function step(old,a){
    const s=upgrade(old);if(s.status!=='active')throw Error('行程已结束');
    const d=cost(s,a);if(d.reason)throw Error(d.reason);
    const n={...s,marks:s.marks.slice(),used:(s.used||[]).slice(),log:s.log.slice()};const event=encounter(s),r=routeOf(s);
    if(a==='search')n.marks.push(stage(s));
    if(a==='gear'){n.used.push(event.index);if(event.type==='lamp'&&!n.marks.includes(stage(s)))n.marks.push(stage(s));}
    n.turn++;n.minutes+=d.mins;n.km=Number((n.km+d.km).toFixed(3));n.energy=clamp(n.energy+d.energy,0,100);n.water-=d.water;n.food-=d.food;n.fuel-=d.fuel;
    if(a==='home')n.returning=true;
    if(a==='stop')n.status='stopped';
    else if(n.returning&&n.km===0)n.status='returned';
    else if(!n.returning&&n.km===r.goal)n.status='delivered';
    else if(n.energy===0)n.status='exhausted';
    const detail=a==='search'?'记下「'+r.clues[stage(s)]+'」':a==='gear'?event.label+' · '+event.item.name:a==='home'?'调转方向，沿原路返回':actions[a];
    n.log.push(timeLabel(n.minutes)+'　'+detail+(d.km?' · '+Math.abs(d.km)+' km':''));
    return n;
  }
  return {routes,effects,actions,item,start,step,cost,weight,stage,routeOf,encounter,packing,load,conditions,timeLabel,elevation,slopes,CAP,upgrade};
})();

const expeditionCatalog=new Map(JSON.parse(equipmentData).map(p=>[p.id,p]));
function readExpedition(uid){
  const entry=one('SELECT revision,body FROM expeditions WHERE uid=?',uid);
  return entry?{revision:entry.revision,game:Expedition.upgrade(JSON.parse(entry.body))}:{revision:0,game:null};
}
function playExpedition(uid,d){
  db.exec('BEGIN IMMEDIATE');
  try{
    const prior=readExpedition(uid);
    if(d.owner!==uid || prior.revision!==d.revision)fail('账号或存档已更新，请读取最新行程',409);
    let game;
    if(d.action==='start'){
      if(prior.game?.status==='active')fail('请先完成或折返当前邮路',409);
      let kit;
      if(d.planId){
        const plan=savedPlans.get(uid,d.planId);
        kit=plan.items.map(Expedition.item);
      }else{
        if(!Array.isArray(d.gear)||!d.gear.length||d.gear.length>expeditionCatalog.size||new Set(d.gear).size!==d.gear.length)fail('请选择图鉴中不同的装备');
        kit=d.gear.map(id=>{const p=expeditionCatalog.get(id);if(!p)fail('装备不存在');return Expedition.item(p);});
      }
      game=Expedition.start(d.route,kit,parseInt(randomHex(2),16)%5,d.supplies);
    }else{
      if(!prior.game)fail('请先选择邮路');
      game=Expedition.step(prior.game,d.action);
    }
    const revision=prior.revision+1;
    run('INSERT OR REPLACE INTO expeditions(uid,revision,body) VALUES(?,?,?)',uid,revision,JSON.stringify(game));
    db.exec('COMMIT');return {revision,game};
  }catch(e){db.exec('ROLLBACK');throw e;}
}

const circles = ['山野闲谈','高山徒步','轻量装备','路线交通'];
const topicKinds = ['讨论','提问'];
const byline = "u.name, COALESCE(s.tint,'杉绿') AS tint,s.avatar_key AS avatarKey";
const authors = ' JOIN users u ON u.id=p.uid LEFT JOIN summit_profiles s ON s.uid=u.id ';
const topicSelect = 'SELECT p.id,p.uid,p.title,p.body,p.circle,p.kind,p.created,p.photo IS NOT NULL AS hasPhoto,'+byline+
  ',(SELECT COUNT(*) FROM summit_likes l WHERE l.pid=p.id) AS likes,(SELECT COUNT(*) FROM summit_replies r WHERE r.pid=p.id) AS replies,'+
  'EXISTS(SELECT 1 FROM summit_likes l WHERE l.pid=p.id AND l.uid=?) AS liked FROM summit_visible_topics p'+authors;
function memberId(id){
  const n=Number(id);
  if(!Number.isSafeInteger(n)||n<1||!one('SELECT 1 FROM users WHERE id=?',n))fail('找不到这位山友',404);
  return n;
}
function topicId(id){
  const n=Number(id);
  if(!Number.isSafeInteger(n)||n<1||!one('SELECT 1 FROM summit_visible_topics WHERE id=?',n))fail('话题不存在',404);
  return n;
}
function profileSummary(uid,id){
  return one("SELECT u.id,"+byline+",COALESCE(s.bio,'') AS bio,"+
    "(SELECT COUNT(*) FROM summit_follows WHERE followed=u.id) AS fans,(SELECT COUNT(*) FROM summit_follows WHERE follower=u.id) AS following,"+
    "EXISTS(SELECT 1 FROM summit_follows WHERE follower=? AND followed=u.id) AS followed,"+
    "(SELECT COUNT(*) FROM summit_likes l JOIN summit_visible_topics t ON t.id=l.pid WHERE t.uid=u.id) AS likes,"+
    "(SELECT COUNT(*) FROM summit_visible_topics WHERE uid=u.id) AS topics,(SELECT COUNT(*) FROM posts WHERE uid=u.id AND status='live') AS reports "+
    "FROM users u LEFT JOIN summit_profiles s ON s.uid=u.id WHERE u.id=?",uid,id);
}
function socialRead(route,uid,id,scope,res){
  if(route==='avatar'){
    const row=one('SELECT avatar FROM summit_profiles WHERE uid=? AND avatar_key=?',Number(id),scope);
    if(!row||!row.avatar)fail('头像已更新',404);
    res.setHeader('Content-Type','image/jpeg');
    res.setHeader('Cache-Control','private, max-age=3600');
    return res.end(row.avatar);
  }
  if(route==='photo'){
    const r=one('SELECT photo FROM summit_visible_topics WHERE id=?',Number(id));
    if(!r||!r.photo)fail('照片不存在',404);
    res.setHeader('Content-Type','image/jpeg');return res.end(r.photo);
  }
  if(route==='feed'){
    const parts=String(scope||'全部|全部|最新').split('|');
    const circle=choice(parts[0],['全部',...circles]),kind=choice(parts[1],['全部',...topicKinds]),sort=choice(parts[2],['最新','热门']);
    const page=Math.max(0,Math.min(100000,Number(id)||0));
    return json(res,all(topicSelect+" WHERE (?='全部' OR p.circle=?) AND (?='全部' OR p.kind=?) ORDER BY "+(sort==='热门'?'(likes+2*replies) DESC,':'')+' p.id DESC LIMIT 21 OFFSET ?',uid,circle,circle,kind,kind,Math.floor(page)*20));
  }
  if(route==='topic'){
    const n=topicId(id),before=Number(scope)||Number.MAX_SAFE_INTEGER;
    const rows=all('SELECT p.id,p.uid,p.body,p.created,'+byline+' FROM summit_replies p'+authors+' WHERE p.pid=? AND p.id<? ORDER BY p.id DESC LIMIT 41',n,before);
    return json(res,{topic:one(topicSelect+' WHERE p.id=?',uid,n),rows:rows.slice(0,40).reverse(),more:rows.length>40});
  }
  if(route==='member'){
    const n=memberId(id);
    return json(res,{user:profileSummary(uid,n),topics:all(topicSelect+' WHERE p.uid=? ORDER BY p.id DESC LIMIT 12',uid,n),reports:all("SELECT id,title,kind,region,day FROM posts WHERE uid=? AND status='live' ORDER BY day DESC LIMIT 12",n),trips:all("SELECT id,title,region,day FROM posts WHERE uid=? AND status='live' AND kind='经历' ORDER BY day DESC",n)});
  }
  if(!uid)fail('请先登录',401);
  if(route==='activity'){
    const type=choice(scope,['收到的赞','新增关注','话题回复']);
    if(type==='新增关注')return json(res,all('SELECT u.id AS uid,'+byline+' FROM summit_follows f JOIN users u ON u.id=f.follower LEFT JOIN summit_profiles s ON s.uid=u.id WHERE f.followed=? ORDER BY f.rowid DESC LIMIT 80',uid));
    const table=type==='收到的赞'?'summit_likes':'summit_replies';
    return json(res,all('SELECT u.id AS uid,'+byline+',p.id AS pid,p.title'+(type==='话题回复'?',a.body':'')+' FROM '+table+' a JOIN summit_visible_topics p ON p.id=a.pid JOIN users u ON u.id=a.uid LEFT JOIN summit_profiles s ON s.uid=u.id WHERE p.uid=? AND a.uid<>? ORDER BY a.rowid DESC LIMIT 80',uid,uid));
  }
  if(route==='inbox'){
    return json(res,all("WITH pairs AS (SELECT recipient AS peer,id FROM summit_messages WHERE sender=? UNION ALL SELECT sender,id FROM summit_messages WHERE recipient=?), last AS (SELECT peer,MAX(id) AS id FROM pairs GROUP BY peer) SELECT last.peer AS id,"+byline+",m.body,m.created,(SELECT COUNT(*) FROM summit_messages x WHERE x.sender=last.peer AND x.recipient=? AND x.seen=0) AS unread FROM last JOIN summit_messages m ON m.id=last.id JOIN users u ON u.id=last.peer LEFT JOIN summit_profiles s ON s.uid=u.id ORDER BY m.id DESC",uid,uid,uid));
  }
  if(route==='thread'){
    const peer=memberId(id),before=Number(scope)||Number.MAX_SAFE_INTEGER;
    const rows=all('SELECT id,sender,body,created FROM summit_messages WHERE ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) AND id<? ORDER BY id DESC LIMIT 51',uid,peer,peer,uid,before);
    return json(res,{peer:profileSummary(uid,peer),rows:rows.slice(0,50).reverse(),more:rows.length>50});
  }
  fail('找不到此资源',404);
}
function socialWrite(route,uid,d,res){
  if(route==='member'){
    const tint=choice(d.tint,['杉绿','岩橙','湖蓝','暮紫']);
    const bio=string(d.bio,0,160,'个人简介');
    if(d.avatar===undefined){
      run('INSERT INTO summit_profiles(uid,bio,tint) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET bio=excluded.bio,tint=excluded.tint',uid,bio,tint);
    }else{
      let avatar=null,key=null;
      if(d.avatar!==null){
        const prefix='data:image/jpeg;base64,';
        if(typeof d.avatar!=='string'||!d.avatar.startsWith(prefix)||d.avatar.length>180000)fail('请选择有效的头像图片');
        const data=cleanAvatar(d.avatar.slice(prefix.length));
        if(!data)fail('头像格式或尺寸不正确，请重新选择图片');
        avatar={$binary:data};key=randomHex(12);
      }
      run('INSERT INTO summit_profiles(uid,bio,tint,avatar,avatar_key) VALUES(?,?,?,?,?) ON CONFLICT(uid) DO UPDATE SET bio=excluded.bio,tint=excluded.tint,avatar=excluded.avatar,avatar_key=excluded.avatar_key',uid,bio,tint,avatar,key);
    }
  }else if(route==='topic'){
    const r=run('INSERT INTO summit_topics(uid,circle,kind,title,body,photo) VALUES(?,?,?,?,?,?)',uid,choice(d.circle,circles),choice(d.kind,topicKinds),string(d.title,1,80,'标题'),string(d.body,1,1600,'正文'),d.photo?readPhoto(d.photo):null);
    return json(res,{id:r.lastInsertRowid});
  }else if(route==='delete-topic'){
    const n=Number(d.id);
    if(!Number.isSafeInteger(n)||n<1)fail('话题不存在',404);
    db.exec('BEGIN IMMEDIATE');
    try{
      const topic=one('SELECT uid,deleted FROM summit_topics WHERE id=?',n);
      if(!topic)fail('话题不存在',404);
      if(topic.uid!==uid)fail('只能删除自己的帖子',403);
      if(!topic.deleted){
        run('DELETE FROM summit_replies WHERE pid=?',n);
        run('DELETE FROM summit_likes WHERE pid=?',n);
        // Keep the ID reserved so an old link or delayed reply cannot target a future post.
        run("UPDATE summit_topics SET deleted=1,title='',body='',photo=NULL WHERE id=? AND uid=?",n,uid);
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }else if(route==='reply'){
    run('INSERT INTO summit_replies(pid,uid,body) VALUES(?,?,?)',topicId(d.id),uid,string(d.body,1,600,'回复'));
  }else if(route==='like'){
    const n=topicId(d.id);
    if(d.on===true)run('INSERT OR IGNORE INTO summit_likes(pid,uid) VALUES(?,?)',n,uid);
    else run('DELETE FROM summit_likes WHERE pid=? AND uid=?',n,uid);
  }else if(route==='follow'){
    const n=memberId(d.id);if(n===uid)fail('这是你自己的主页');
    if(d.on===true)run('INSERT OR IGNORE INTO summit_follows(follower,followed) VALUES(?,?)',uid,n);
    else run('DELETE FROM summit_follows WHERE follower=? AND followed=?',uid,n);
  }else if(route==='send'){
    const peer=memberId(d.id);if(peer===uid)fail('请选择其他山友');
    const key=string(d.key,12,80,'消息编号'),body=string(d.body,1,1200,'消息');
    run('INSERT OR IGNORE INTO summit_messages(sender,recipient,body,client_key) VALUES(?,?,?,?)',uid,peer,body,key);
  }else if(route==='read'){
    run('UPDATE summit_messages SET seen=1 WHERE sender=? AND recipient=? AND id<=?',memberId(d.id),uid,Number(d.through)||0);
  }else fail('找不到此资源',404);
  return json(res,{ok:true});
}
