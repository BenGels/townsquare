// what the character reference and the night order have in common
import { mapState } from "vuex";
import { editionUrl, iconUrl } from "../../images.js";

export default {
  computed: {
    /**
     * The logo of the edition, own ones only if images are allowed
     * @returns {string}
     */
    logo: function() {
      const { id, logo, isOfficial } = this.edition;
      if (isOfficial) return editionUrl(id);
      return (this.grimoire.isImageOptIn && logo) || "";
    },
    ...mapState(["edition", "grimoire"])
  },
  methods: {
    iconOf(role) {
      const url =
        role.image && this.grimoire.isImageOptIn
          ? role.image
          : iconUrl(role.imageAlt || role.id);
      return { backgroundImage: `url(${url})` };
    }
  }
};
