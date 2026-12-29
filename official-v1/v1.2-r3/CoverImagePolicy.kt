package com.example

import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.net.InetAddress

internal object CoverImagePolicy {
    fun imageUrl(raw: String?): HttpUrl? {
        val url = raw?.takeIf { it.length <= 16_384 }?.toHttpUrlOrNull() ?: return null
        if (!url.isHttps || url.port != 443 || url.username.isNotEmpty() || url.password.isNotEmpty()) return null
        val host = url.host.lowercase()
        if (host.contains(':') || host.matches(Regex("^[0-9.]+$")) || host == "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
            host == "appassets.androidplatform.net" || host.endsWith(".internal")) return null
        return url
    }

    fun googleOriginal(href: String?): String? {
        val link = imageUrl(href) ?: return null
        if (link.host != "google.com" && !link.host.endsWith(".google.com")) return null
        return imageUrl(link.queryParameter("imgurl"))?.toString()
    }

    fun candidates(href: String?, src: String?, imageRef: String?): List<String> =
        listOfNotNull(googleOriginal(href), src, imageRef)
            .filter { imageUrl(it) != null || it.startsWith("data:image/", ignoreCase = true) }
            .distinct()

    fun publicAddress(address: InetAddress): Boolean {
        if (address.isAnyLocalAddress || address.isLoopbackAddress || address.isLinkLocalAddress ||
            address.isSiteLocalAddress || address.isMulticastAddress) return false
        val a = address.address.map { it.toInt() and 255 }
        if (a.size == 4) {
            val first = a[0]; val second = a[1]
            if (first == 0 || first >= 224 || first == 100 && second in 64..127 ||
                first == 192 && second == 0 || first == 198 && second in 18..19) return false
        }
        if (a.size == 16 && (a[0] and 0xfe) == 0xfc) return false
        return true
    }
}
