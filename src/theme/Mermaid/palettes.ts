// Mermaid theme variables for each color mode, used with the 'base' theme
// (the only mermaid theme that can be customised).
// Mermaid derives the other colors from these values, so they must be plain
// colors (no CSS variables). They match the --nh-* variables of custom.css.
// See https://mermaid.js.org/config/theming.html

const palettes = {
  light: {
    darkMode: false,
    background: '#ffffff', // --nh-white
    primaryColor: '#eeeef4', // light tint of --nh-light-grey
    primaryTextColor: '#2d334f', // --nh-black
    primaryBorderColor: '#982135', // --nh-dark-red
    nodeTextColor: '#2d334f', // --nh-black
    lineColor: '#982135', // --nh-dark-red
    tertiaryColor: '#ffffff', // --nh-white
    tertiaryBorderColor: '#c8c9db', // --nh-light-grey
    tertiaryTextColor: '#2d334f', // --nh-black
    edgeLabelBackground: '#ffffff', // --nh-white
    titleColor: '#4b5563', // subgraph titles, contrast 7.6:1 on white
  },
  // Palette of the graphs compiled for the mdbook documentation
  // (common/mermaid-config.json).
  dark: {
    darkMode: true,
    background: '#3a3a3a', // --nh-dark-grey
    primaryColor: '#666666', // --nh-grey
    primaryTextColor: '#ffffff', // --nh-white
    primaryBorderColor: '#ff5e0e', // --nh-orange
    nodeTextColor: '#ffffff', // --nh-white
    lineColor: '#ff5e0e', // --nh-orange
    tertiaryColor: '#3a3a3a', // --nh-dark-grey
    tertiaryBorderColor: '#c8c9db', // --nh-light-grey
    tertiaryTextColor: '#ffffff', // --nh-white
    edgeLabelBackground: '#3a3a3a', // --nh-dark-grey
    titleColor: '#c8c9db', // --nh-light-grey, subgraph titles, contrast 7:1
  },
};

export default palettes;
