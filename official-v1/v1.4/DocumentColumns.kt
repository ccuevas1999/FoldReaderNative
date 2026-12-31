package com.example

import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream
import javax.xml.parsers.DocumentBuilderFactory
import org.json.JSONArray
import org.json.JSONObject
import org.w3c.dom.Element

/** Read section-level column settings missing from the Google HTML export.
 *  Only the layout and short paragraph anchors are retained, locally. */
object DocumentColumns {
    private const val W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    private fun Element.direct(tag: String): Element? {
        var n = firstChild
        while (n != null) {
            if (n is Element && n.namespaceURI == W && n.localName == tag) return n
            n = n.nextSibling
        }
        return null
    }
    private fun Element.attr(tag:String) = getAttributeNS(W,tag)
    private fun text(p:Element):String {
        val nodes=p.getElementsByTagNameNS(W,"t")
        val b=StringBuilder()
        for(i in 0 until nodes.length) b.append(nodes.item(i).textContent)
        return b.toString().trim().take(240)
    }
    fun read(zipBytes:ByteArray):JSONArray {
        var xml:ByteArray?=null
        ZipInputStream(ByteArrayInputStream(zipBytes)).use { zip ->
            while(true) {
                val entry=zip.nextEntry ?: break
                if(entry.name=="word/document.xml") {
                    val out=java.io.ByteArrayOutputStream()
                    val buf=ByteArray(8192)
                    while(true) {
                        val n=zip.read(buf)
                        if(n<0) break
                        if(out.size()+n>24*1024*1024) error("Document layout too large")
                        out.write(buf,0,n)
                    }
                    xml=out.toByteArray();break
                }
                zip.closeEntry()
            }
        }
        val bytes=xml ?: error("Missing document layout")
        // No untrusted DTDs or entity expansion.
        if(bytes.toString(Charsets.UTF_8).contains("<!DOCTYPE",ignoreCase=true)) error("Unexpected document type")
        val factory=DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware=true
            isExpandEntityReferences=false
            runCatching { setFeature("http://apache.org/xml/features/disallow-doctype-decl",true) }
            runCatching { setFeature("http://xml.org/sax/features/external-general-entities",false) }
            runCatching { setFeature("http://xml.org/sax/features/external-parameter-entities",false) }
        }
        val root=factory.newDocumentBuilder().parse(ByteArrayInputStream(bytes))
        val body=root.getElementsByTagNameNS(W,"body").item(0) as? Element ?: error("Missing document body")
        val result=JSONArray()
        val anchors=ArrayDeque<String>()
        var count=0
        fun addSection(section:Element) {
            val cols=section.direct("cols")
            val countCols=(cols?.attr("num")?.toIntOrNull() ?: 1).coerceIn(1,3)
            val gap=(cols?.attr("space")?.toIntOrNull() ?: cols?.direct("col")?.attr("space")?.toIntOrNull() ?: 360).coerceIn(0,1800)/15.0
            result.put(JSONObject().put("count",countCols).put("gap",gap).put("ordinal",count).put("end",JSONArray(anchors.toList())))
            anchors.clear()
        }
        var n=body.firstChild
        while(n!=null) {
            if(n is Element && n.namespaceURI==W) {
                when(n.localName) {
                    "p" -> {
                        count++
                        val t=text(n)
                        if(t.isNotBlank()) { anchors.addLast(t); if(anchors.size>4) anchors.removeFirst() }
                        n.direct("pPr")?.direct("sectPr")?.let { addSection(it) }
                    }
                    "sectPr" -> addSection(n)
                }
            }
            n=n.nextSibling
        }
        return result
    }
}
