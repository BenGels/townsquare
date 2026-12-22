// what the character reference and the night order have in common
import { mapState } from "vuex";

export default {
  computed: {
    /**
     * The logo of the edition, own ones only if images are allowed
     * @returns {string}
     */
    logo: function() {
      const { id, logo, isOfficial } = this.edition;
      if (isOfficial) return require("../../assets/editions/" + id + ".png");
      return (this.grimoire.isImageOptIn && logo) || "";
    },
    ...mapState(["edition", "grimoire"])
  },
  methods: {
    iconOf(role) {
      const url =
        role.image && this.grimoire.isImageOptIn
          ? role.image
          : require("../../assets/icons/" + (role.imageAlt || role.id) + ".png");
      return { backgroundImage: `url(${url})` };
    }
  }
};
