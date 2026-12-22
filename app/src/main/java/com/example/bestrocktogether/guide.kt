package com.example.bestrocktogether

import android.os.Bundle
import androidx.fragment.app.Fragment
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageButton
import android.widget.TextView
import androidx.fragment.app.DialogFragment
import io.noties.markwon.Markwon

class GuideDialogFragment : DialogFragment() {

    override fun onCreateView(
        inflater: LayoutInflater, container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View? {
        val view = inflater.inflate(R.layout.fragment_guide, container, false)

        val markdownText = """
            **Version de test : transfert direct NetherNet (26.60 / 26.70)**

            1. Connecte ton téléphone et ta console au même Wi-Fi / réseau local.
            2. Entre l’adresse DNS et le port TCP du serveur Bedrock. Coche HTTPS si le serveur le propose (requis par certaines consoles 26.70).
            3. Teste la connexion, puis démarre le transfert. Attends que le monde soit annoncé.
            4. Dans Minecraft sur la console, sélectionne le monde LAN. La console se reconnecte directement au serveur cible. Garde l’application ouverte jusqu’à la fin de la connexion.
            5. Une fois la partie chargée, ferme l’application : si la console reste connectée, le transfert direct fonctionne.

            Attention : prototype expérimental, serveur NetherNet uniquement. Pas de changement de compte, de DNS ni de redirection de ports. La compatibilité avec une vraie console reste à tester.
        """.trimIndent()

        val textView: TextView = view.findViewById(R.id.guide)
        val markwon = context?.let { Markwon.create(it) }
        if (markwon != null) {
            markwon.setMarkdown(textView, markdownText)
        }


        val closeButton: ImageButton = view.findViewById(R.id.close_button)
        closeButton.setOnClickListener {
            dismiss()
        }

        return view
    }
}
